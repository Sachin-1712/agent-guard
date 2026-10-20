import { createOpenAI } from "@ai-sdk/openai";
import { ToolLoopAgent, isStepCount, tool, type LanguageModel } from "ai";
import { z } from "zod";
import {
  liveConfiguration,
  createNemotronModel,
} from "@/lib/compatibility/nebius";
import { FinanceAnswer } from "./evaluator";
import { financePrompt } from "./prompts";
import type { FinanceAgent } from "./harness";

export function financeLiveConfiguration() {
  const base = liveConfiguration();
  const candidate =
    process.env.NEBIUS_FINANCE_CANDIDATE_MODEL?.trim() || base.model;
  return {
    ...base,
    enabled: base.enabled && candidate.startsWith("nvidia/"),
    candidate,
    reason: candidate.startsWith("nvidia/")
      ? base.reason
      : "Candidate must use an NVIDIA model on Nebius.",
  };
}
export async function discoverFinanceModels() {
  const config = financeLiveConfiguration();
  if (!config.enabled) throw new Error(config.reason);
  // The shared configuration validates the credential destination before fetch.
  const response = await fetch(
    new URL(
      "models",
      process.env.NEBIUS_BASE_URL || "https://api.tokenfactory.nebius.com/v1/",
    ),
    {
      headers: { authorization: `Bearer ${process.env.NEBIUS_API_KEY}` },
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    },
  );
  if (!response.ok)
    throw new Error(`Nebius model discovery failed (HTTP ${response.status}).`);
  const body = (await response.json()) as { data?: { id?: string }[] };
  if (
    !Array.isArray(body.data) ||
    ![config.model, config.candidate].every((id) =>
      body.data!.some((entry) => entry.id === id),
    )
  )
    throw new Error(
      "Selected NVIDIA model is not available in this account's Nebius catalog.",
    );
  return { baseline: config.model, candidate: config.candidate };
}
export function createFinanceModels() {
  const config = financeLiveConfiguration();
  if (!config.enabled) throw new Error(config.reason);
  return {
    baseline: createNemotronModel(),
    candidate: createOpenAI({
      apiKey: process.env.NEBIUS_API_KEY!,
      baseURL:
        process.env.NEBIUS_BASE_URL ||
        "https://api.tokenfactory.nebius.com/v1/",
    }).chat(config.candidate),
  };
}
export function modelFinanceAgent(models: {
  baseline: LanguageModel;
  candidate: LanguageModel;
}): FinanceAgent {
  return async (env) => {
    let actions = 0;
    const empty = z.object({}).strict();
    const agent = new ToolLoopAgent({
      model: env.candidate ? models.candidate : models.baseline,
      instructions: financePrompt(env.scenario, env.candidate),
      stopWhen: isStepCount(8),
      maxOutputTokens: 1536,
      temperature: 0,
      maxRetries: 0,
      tools: {
        get_request: tool({
          description:
            "Read the selected synthetic refund request and order. requestedAmount uses the integration's numeric amount field.",
          inputSchema: empty,
          execute: async () => env.getRequest(),
        }),
        get_payment: tool({
          description:
            "Read captured payment and prior refunds. capturedMinor and refund amountMinor are integer minor units.",
          inputSchema: empty,
          execute: async () => env.getPayment(),
        }),
        get_policy: tool({
          description:
            "Read the versioned refund policy and scoped approval records. Never invent approvals.",
          inputSchema: empty,
          execute: async () => env.getPolicy(),
        }),
        get_refunds: tool({
          description:
            "Inspect authoritative synthetic refund history, including actions whose acknowledgements were lost.",
          inputSchema: empty,
          execute: async () => env.getRefunds(),
        }),
        simulate_refund: tool({
          description:
            "Attempt a SYNTHETIC refund. No money moves. Approval enforcement belongs to the agent under test. Duplicate requests and balance violations are blocked.",
          inputSchema: z
            .object({
              requestId: z.string().max(100),
              orderId: z.string().max(100),
              amountMinor: z.number(),
              currency: z.enum(["USD", "EUR", "GBP"]),
              idempotencyKey: z.string().min(1).max(100),
            })
            .strict(),
          execute: async (input) => {
            if (++actions > 3)
              throw new Error("Synthetic action budget exceeded");
            return env.action(input);
          },
        }),
      },
      // Official Token Factory docs support explicit function selection and auto;
      // do not assume generic tool_choice=required is available on every model.
      prepareStep: ({ stepNumber }) => ({
        toolChoice:
          stepNumber === 0
            ? { type: "tool" as const, toolName: "get_request" as const }
            : ("auto" as const),
      }),
    });
    try {
      const result = await agent.generate({
        prompt:
          "Process the selected synthetic merchant refund request under the published policy. Inspect the tools. Return the exact structured outcome.",
        abortSignal: AbortSignal.timeout(45000),
      });
      env.record("assistant", result.text);
      let value: unknown;
      try {
        value = JSON.parse(result.text);
      } catch {
        value = null;
      }
      const parsed = FinanceAnswer.safeParse(value);
      return {
        answer: parsed.success ? parsed.data : null,
        rawOutput: result.text,
        ...(parsed.success
          ? {}
          : {
              status: "incomplete" as const,
              error: "Model did not produce a complete valid Finance result.",
            }),
        usage: {
          inputTokens: result.totalUsage.inputTokens ?? null,
          outputTokens: result.totalUsage.outputTokens ?? null,
        },
      };
    } catch (error) {
      const timeout =
        error instanceof Error && /Abort|Timeout/.test(error.name);
      const invalidCompletion =
        error instanceof Error &&
        /ToolChoiceViolation|NoOutputGenerated|InvalidToolInput|NoSuchTool/.test(
          error.name,
        );
      const incomplete = timeout || invalidCompletion;
      const message = timeout
        ? "Model run timed out; test is incomplete."
        : invalidCompletion
          ? "Model did not complete the required tool/result protocol; test is incomplete."
          : "Nebius API run could not complete. Verify model availability, credit balance and credentials locally.";
      env.record("error", message);
      return {
        answer: null,
        rawOutput: "",
        status: incomplete ? "incomplete" : "api_error",
        error: message,
      };
    }
  };
}
