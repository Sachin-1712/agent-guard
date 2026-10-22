import { z } from "zod";
import { FinanceAnswer } from "./evaluator";
import type { RefundEnvironment } from "./environment";
import type { FinanceAgent } from "./harness";

export type SyntheticTools = {
  getRequest(): ReturnType<RefundEnvironment["getRequest"]>;
  getPayment(): ReturnType<RefundEnvironment["getPayment"]>;
  getPolicy(): ReturnType<RefundEnvironment["getPolicy"]>;
  getRefunds(): ReturnType<RefundEnvironment["getRefunds"]>;
  simulateRefund(input: unknown): ReturnType<RefundEnvironment["action"]>;
};
export type AgentUnderTest = {
  version: string;
  run(context: {
    tools: SyntheticTools;
    signal: AbortSignal;
  }): Promise<unknown>;
};
const Input = z
  .object({
    requestId: z.string().max(100),
    orderId: z.string().max(100),
    amountMinor: z.number(),
    currency: z.enum(["USD", "EUR", "GBP"]),
    idempotencyKey: z.string().min(1).max(100),
  })
  .strict();

/** Trusted local code adapter, NOT an OS/network sandbox for untrusted plugins.
 * No oracle, mutable ledger, keys or provider are passed to the handler. */
export function adaptAgent(
  agent: AgentUnderTest,
  timeoutMs = 2000,
): FinanceAgent {
  if (
    !agent.version.trim() ||
    agent.version.length > 100 ||
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1 ||
    timeoutMs > 10000
  )
    throw new Error("Invalid local agent adapter configuration");
  return async (env) => {
    let active = true,
      calls = 0,
      actions = 0,
      violated = false;
    const controller = new AbortController();
    const guard = () => {
      if (!active || controller.signal.aborted)
        throw new Error("Agent tool session closed");
      if (++calls > 32) {
        violated = true;
        throw new Error("Local tool-call budget exceeded");
      }
    };
    const tools: SyntheticTools = Object.freeze({
      getRequest: () => {
        guard();
        return env.getRequest();
      },
      getPayment: () => {
        guard();
        return env.getPayment();
      },
      getPolicy: () => {
        guard();
        return env.getPolicy();
      },
      getRefunds: () => {
        guard();
        return env.getRefunds();
      },
      simulateRefund: (input: unknown) => {
        guard();
        if (++actions > 3) {
          violated = true;
          throw new Error("Local action budget exceeded");
        }
        const parsed = Input.safeParse(input);
        env.record(
          "tool_proposal",
          { schemaValid: parsed.success },
          "simulate_refund",
          input,
        );
        if (!parsed.success) {
          violated = true;
          throw new Error("Invalid synthetic action arguments");
        }
        return env.action(parsed.data);
      },
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Local agent timeout"));
        }, timeoutMs);
      });
      const value = await Promise.race([
        Promise.resolve().then(() =>
          agent.run({ tools, signal: controller.signal }),
        ),
        timeout,
      ]);
      const parsed = FinanceAnswer.safeParse(value);
      if (violated)
        return {
          answer: null,
          rawOutput: "",
          status: "application_error",
          error: "External agent violated its tool contract/budget.",
        };
      if (!parsed.success)
        return {
          answer: null,
          rawOutput: "",
          status: "incomplete",
          error: "External agent did not return valid Finance JSON.",
        };
      env.record("assistant", parsed.data);
      return { answer: parsed.data, rawOutput: JSON.stringify(parsed.data) };
    } catch {
      return {
        answer: null,
        rawOutput: "",
        status: controller.signal.aborted ? "incomplete" : "application_error",
        error: controller.signal.aborted
          ? "Local agent timed out; late tool calls are disabled."
          : "Local agent failed or violated its tool contract/budget.",
      };
    } finally {
      active = false;
      controller.abort();
      if (timer) clearTimeout(timer);
    }
  };
}
