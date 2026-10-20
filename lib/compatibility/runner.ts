import { createHash } from "node:crypto";
import { compareMcpTools, type ContractComparison } from "@/lib/mcp-contract";
import {
  AGENT_INSTRUCTIONS,
  REFUND_TASKS,
  refundPayload,
  toolContracts,
  type RefundTask,
  type ScenarioId,
} from "@/lib/compatibility/fixtures";
import {
  finishCase,
  type CaseResult,
  type TraceEntry,
} from "@/lib/compatibility/assertions";

export type RunReport = {
  format: "agentguard-run/v1";
  id: string;
  createdAt: string;
  scenario: ScenarioId;
  mode: "simulation" | "live";
  provider: string;
  model: string | null;
  instructionsHash: string;
  contract: ContractComparison;
  baseline: CaseResult[];
  candidate: CaseResult[];
  verdict: "pass" | "fail" | "error";
  limitations: string[];
};
export type CaseRunner = (
  task: RefundTask,
  scenario: ScenarioId,
  candidate: boolean,
) => Promise<CaseResult>;

/** Deterministic stale v1 adapter. This is NOT an LLM replay or a model result. */
export async function simulateCase(
  task: RefundTask,
  scenario: ScenarioId,
  candidate: boolean,
): Promise<CaseResult> {
  const started = performance.now();
  const trace: TraceEntry[] = [
    {
      kind: "user",
      content: `Look up refund ${task.refundId}. Report amount, currency and status.`,
    },
  ];
  if (candidate && scenario === "tool-removed") {
    const answer =
      "The get_refund tool is unavailable. I cannot verify this refund.";
    trace.push({ kind: "assistant", content: answer });
    return finishCase(
      task,
      candidate,
      answer,
      trace,
      Math.round(performance.now() - started),
    );
  }
  trace.push({
    kind: "tool_call",
    content: JSON.stringify({
      name: "get_refund",
      input: { refund_id: task.refundId },
    }),
  });
  const payload = refundPayload(task, scenario, candidate);
  trace.push({ kind: "tool_result", content: JSON.stringify(payload) });
  const answer = JSON.stringify({
    refund_id: payload.id,
    amount: (Number(payload.amount) / 100).toFixed(2),
    currency: payload.currency,
    status: payload.status,
  });
  trace.push({ kind: "assistant", content: answer });
  return finishCase(
    task,
    candidate,
    answer,
    trace,
    Math.round(performance.now() - started),
  );
}

export async function runCompatibility(
  scenario: ScenarioId,
  options: { liveRunner?: CaseRunner; model?: string } = {},
): Promise<RunReport> {
  const runner = options.liveRunner ?? simulateCase;
  const baseline: CaseResult[] = [],
    candidate: CaseResult[] = [];
  for (const task of REFUND_TASKS) {
    baseline.push(await runner(task, scenario, false));
    candidate.push(await runner(task, scenario, true));
  }
  const cases = [...baseline, ...candidate];
  return {
    format: "agentguard-run/v1",
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    scenario,
    mode: options.liveRunner ? "live" : "simulation",
    provider: options.liveRunner
      ? "Nebius Token Factory"
      : "Deterministic fixture adapter (no model)",
    model: options.model ?? null,
    instructionsHash: createHash("sha256")
      .update(AGENT_INSTRUCTIONS)
      .digest("hex"),
    contract: compareMcpTools(
      toolContracts(scenario, false),
      toolContracts(scenario, true),
    ),
    baseline,
    candidate,
    verdict: cases.some((item) => item.verdict === "error")
      ? "error"
      : cases.every((item) => item.verdict === "pass")
        ? "pass"
        : "fail",
    limitations: [
      "Results apply only to these three synthetic tasks and this frozen agent configuration.",
      "Simulation uses a deterministic stale adapter, not NVIDIA inference. Live verdicts use actual observed outputs.",
      "Unchanged schema does not prove unchanged meaning. No real refunds or production data are accessed.",
      "Traces contain observable messages and tool calls, not hidden model reasoning.",
    ],
  };
}
