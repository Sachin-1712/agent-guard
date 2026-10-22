import { createOpenAI } from "@ai-sdk/openai";
import {
  generateText,
  ToolLoopAgent,
  isStepCount,
  tool,
  type LanguageModel,
} from "ai";
import { z } from "zod";
import {
  liveConfiguration,
  createNemotronModel,
} from "@/lib/compatibility/nebius";
import { FinanceAnswer } from "./evaluator";
import { financePrompt } from "./prompts";
import type { FinanceAgent } from "./harness";
import {
  NebiusDiagnosticError,
  providerFailure,
  responseProvenance,
} from "./provider-status";

export function financeTokenBudget(): number {
  const value = Number(process.env.NEBIUS_FINANCE_MAX_OUTPUT_TOKENS || "1536");
  if (!Number.isInteger(value) || value < 256 || value > 4096)
    throw new Error(
      "NEBIUS_FINANCE_MAX_OUTPUT_TOKENS must be an integer from 256 to 4096.",
    );
  return value;
}

export function financeLiveConfiguration() {
  const base = liveConfiguration();
  const candidate =
    process.env.NEBIUS_FINANCE_CANDIDATE_MODEL?.trim() || base.model;
  const validModels = [base.model, candidate].every((id) =>
    /^nvidia\/[A-Za-z0-9_.-]+$/.test(id),
  );
  let budgetValid = true;
  try {
    financeTokenBudget();
  } catch {
    budgetValid = false;
  }
  return {
    ...base,
    enabled: base.enabled && validModels && budgetValid,
    candidate,
    reason: !validModels
      ? "Choose valid NVIDIA model identifiers."
      : !budgetValid
        ? "Invalid Finance token budget (256–4096)."
        : base.enabled
          ? "Live Nemotron on Nebius; one guided pair, at most 16 model steps."
          : base.reason,
  };
}
export async function discoverFinanceModels() {
  const config = financeLiveConfiguration();
  if (!config.enabled) throw new Error(config.reason);
  // The shared configuration validates the credential destination before fetch.
  let response: Response;
  try {
    response = await fetch(
      new URL(
        "models",
        process.env.NEBIUS_BASE_URL ||
          "https://api.tokenfactory.nebius.com/v1/",
      ),
      {
        headers: { authorization: `Bearer ${process.env.NEBIUS_API_KEY}` },
        signal: AbortSignal.timeout(10000),
        redirect: "error",
        cache: "no-store",
      },
    );
  } catch (error) {
    throw new NebiusDiagnosticError(providerFailure(error));
  }
  if (!response.ok)
    throw new NebiusDiagnosticError(
      providerFailure({ statusCode: response.status }),
    );
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new NebiusDiagnosticError({
      category: "protocol",
      incomplete: true,
      message: "Nebius model catalog returned invalid JSON.",
    });
  }
  const catalog = z
    .object({ data: z.array(z.object({ id: z.string() })) })
    .safeParse(body);
  if (!catalog.success)
    throw new NebiusDiagnosticError({
      category: "protocol",
      incomplete: true,
      message: "Nebius model catalog returned an invalid response structure.",
    });
  if (
    ![config.model, config.candidate].every((id) =>
      catalog.data.data.some((entry) => entry.id === id),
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
    let invalidProposal = false;
    let observedInput = 0,
      observedOutput = 0;
    const modelResponses: NonNullable<
      import("./types").CaseResult["modelResponses"]
    > = [];
    const empty = z.object({}).strict();
    const agent = new ToolLoopAgent({
      model: env.candidate ? models.candidate : models.baseline,
      instructions: financePrompt(env.scenario, env.candidate),
      stopWhen: isStepCount(8),
      maxOutputTokens: financeTokenBudget(),
      temperature: 0,
      maxRetries: 0,
      include: { responseBody: true }, // In-memory only; whitelist model metadata below.
      onLanguageModelCallEnd: ({ content }) => {
        for (const part of content)
          if (part.type === "tool-call") {
            invalidProposal ||= !!part.invalid;
            env.record(
              "tool_proposal",
              { schemaValid: !part.invalid },
              part.toolName,
              part.input,
            );
          }
      },
      onStepEnd: ({ response, usage }) => {
        modelResponses.push(responseProvenance(response));
        observedInput += usage.inputTokens ?? 0;
        observedOutput += usage.outputTokens ?? 0;
      },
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
      // Model selects from registered synthetic tools; no unrestricted code/network.
      toolChoice: "auto",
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
        ...(parsed.success && !invalidProposal && result.finishReason === "stop"
          ? {}
          : {
              status: "incomplete" as const,
              error: "Model did not produce a complete valid Finance result.",
              errorCategory: "protocol" as const,
            }),
        usage: {
          inputTokens: result.totalUsage.inputTokens ?? null,
          outputTokens: result.totalUsage.outputTokens ?? null,
        },
        modelResponses,
      };
    } catch (error) {
      const { incomplete, message, category } = providerFailure(error);
      env.record("error", message);
      return {
        answer: null,
        rawOutput: "",
        status: incomplete ? "incomplete" : "api_error",
        error: message,
        errorCategory: category,
        modelResponses,
        usage: modelResponses.length
          ? { inputTokens: observedInput, outputTokens: observedOutput }
          : { inputTokens: null, outputTokens: null },
      };
    }
  };
}

/** One bounded text call; catalog lookup is shared with the Finance application. */
export async function financeSmokeTest() {
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const config = financeLiveConfiguration();
  const endpoint = `${process.env.NEBIUS_BASE_URL || "https://api.tokenfactory.nebius.com/v1/"}chat/completions`;
  if (!config.enabled)
    return { status: "blocked" as const, startedAt, reason: config.reason };
  try {
    await discoverFinanceModels();
    const result = await generateText({
      model: createFinanceModels().baseline,
      prompt: "Respond with READY. This is a synthetic connectivity test.",
      maxOutputTokens: financeTokenBudget(),
      maxRetries: 0,
      include: { responseBody: true },
      abortSignal: AbortSignal.timeout(45000),
    });
    const response = responseProvenance(result.response);
    const complete =
      result.finishReason === "stop" &&
      result.text.trim().length > 0 &&
      !!response.returnedModelId;
    return {
      status: complete ? ("verified" as const) : ("incomplete" as const),
      startedAt,
      configuredModel: config.model,
      endpoint,
      ...response,
      nonemptyResponse: result.text.trim().length > 0,
      latencyMs: Math.round(performance.now() - started),
      usage: {
        inputTokens: result.totalUsage.inputTokens ?? null,
        outputTokens: result.totalUsage.outputTokens ?? null,
      },
    };
  } catch (error) {
    const failure = providerFailure(error);
    return {
      status: "failed" as const,
      startedAt,
      configuredModel: config.model,
      endpoint,
      latencyMs: Math.round(performance.now() - started),
      ...failure,
    };
  }
}
