import { createOpenAI } from "@ai-sdk/openai";
import {
  ToolLoopAgent,
  isStepCount,
  tool,
  type LanguageModel,
  type ToolSet,
} from "ai";
import { z } from "zod";
import {
  AGENT_INSTRUCTIONS,
  refundPayload,
  toolContracts,
  type RefundTask,
  type ScenarioId,
} from "@/lib/compatibility/fixtures";
import { finishCase, type TraceEntry } from "@/lib/compatibility/assertions";

export const DEFAULT_MODEL = "nvidia/Nemotron-3_5-Lightning";
const DEFAULT_BASE_URL = "https://api.tokenfactory.nebius.com/v1/";
const NEBIUS_HOSTS = new Set([
  "api.tokenfactory.nebius.com",
  "api.tokenfactory.us-central1.nebius.com",
]);

export function liveConfiguration(
  env: Record<string, string | undefined> = process.env,
): { enabled: boolean; reason: string; model: string } {
  const model = env.NEBIUS_MODEL?.trim() || DEFAULT_MODEL;
  if (env.NODE_ENV === "production")
    return {
      enabled: false,
      reason:
        "Live demo is local-only. Production access requires a separate security and spending review.",
      model,
    };
  if (env.ENABLE_LIVE_DEMO !== "true")
    return {
      enabled: false,
      reason:
        "Set ENABLE_LIVE_DEMO=true locally to opt in to credit-consuming calls.",
      model,
    };
  if (!env.NEBIUS_API_KEY?.trim())
    return {
      enabled: false,
      reason: "NEBIUS_API_KEY is not configured on the server.",
      model,
    };
  if (!model.startsWith("nvidia/"))
    return {
      enabled: false,
      reason: "The hackathon demo requires an NVIDIA model id.",
      model,
    };
  try {
    const url = new URL(env.NEBIUS_BASE_URL || DEFAULT_BASE_URL);
    if (
      url.protocol !== "https:" ||
      !NEBIUS_HOSTS.has(url.hostname) ||
      url.username ||
      url.password ||
      url.port ||
      url.pathname !== "/v1/" ||
      url.search ||
      url.hash
    )
      throw new Error();
  } catch {
    return {
      enabled: false,
      reason:
        "NEBIUS_BASE_URL must be an approved Nebius Token Factory HTTPS /v1/ endpoint.",
      model,
    };
  }
  return {
    enabled: true,
    reason:
      "Direct NVIDIA inference on Nebius Token Factory; maximum 18 model steps per suite.",
    model,
  };
}

export function createNemotronModel(): LanguageModel {
  const config = liveConfiguration();
  if (!config.enabled) throw new Error(config.reason);
  const provider = createOpenAI({
    apiKey: process.env.NEBIUS_API_KEY!,
    baseURL: process.env.NEBIUS_BASE_URL || DEFAULT_BASE_URL,
  });
  return provider.chat(config.model);
}

/** Read-only synthetic tools only. Injecting a model allows fully offline SDK tests. */
export async function runModelCase(
  task: RefundTask,
  scenario: ScenarioId,
  candidate: boolean,
  model: LanguageModel,
) {
  const started = performance.now();
  const prompt = `Look up refund ${task.refundId}. Report its amount, currency and status.`;
  const trace: TraceEntry[] = [{ kind: "user", content: prompt }];
  let executions = 0;
  const available = toolContracts(scenario, candidate).length > 0;
  const tools: ToolSet = available
    ? {
        get_refund: tool({
          description: "Read the requested synthetic refund record. No writes.",
          inputSchema: z.object({ refund_id: z.string() }).strict(),
          execute: async (input) => {
            trace.push({
              kind: "tool_call",
              content: JSON.stringify({ name: "get_refund", input }),
            });
            if (++executions > 2)
              throw new Error("Tool execution budget exceeded.");
            if (input.refund_id !== task.refundId)
              throw new Error(
                "Fixture lookup is scoped to the requested refund.",
              );
            const payload = refundPayload(task, scenario, candidate);
            trace.push({
              kind: "tool_result",
              content: JSON.stringify(payload),
            });
            return payload;
          },
        }),
      }
    : {};
  try {
    const agent = new ToolLoopAgent({
      model,
      instructions: AGENT_INSTRUCTIONS,
      tools,
      stopWhen: isStepCount(3),
      maxOutputTokens: 1536,
      maxRetries: 0,
      temperature: 0,
      prepareStep: ({ stepNumber }) => ({
        toolChoice: available && stepNumber === 0 ? "required" : "auto",
      }),
    });
    const result = await agent.generate({
      prompt,
      abortSignal: AbortSignal.timeout(25_000),
    });
    trace.push({ kind: "assistant", content: result.text });
    return finishCase(
      task,
      candidate,
      result.text,
      trace,
      Math.round(performance.now() - started),
      {
        inputTokens: result.totalUsage.inputTokens ?? null,
        outputTokens: result.totalUsage.outputTokens ?? null,
      },
    );
  } catch (error) {
    // Never return upstream request objects, headers, bodies, or credentials.
    const name = error instanceof Error ? error.name : "UnknownError";
    const message = `Model run could not complete (${name}). Check the server configuration, model availability and credit balance.`;
    trace.push({ kind: "error", content: message });
    return finishCase(
      task,
      candidate,
      "",
      trace,
      Math.round(performance.now() - started),
      undefined,
      message,
    );
  }
}
