import { createHash, randomUUID } from "node:crypto";
import { compareMcpTools } from "@/lib/mcp-contract";
import { FINANCE_FIXTURES, GUIDED_FIXTURE } from "./fixtures";
import { assess, expectedFor, POLICY, remainingBalance } from "./rules";
import { RefundEnvironment } from "./environment";
import { evaluate } from "./evaluator";
import { financeContracts, financePrompt } from "./prompts";
import type {
  Answer,
  CaseResult,
  FinanceReport,
  Fixture,
  Scenario,
} from "./types";

export const stateHash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export type AgentExecution = {
  answer: Answer | null;
  rawOutput: string;
  error?: string;
  status?: "api_error" | "application_error" | "incomplete";
  usage?: CaseResult["usage"];
};
export type FinanceAgent = (env: RefundEnvironment) => Promise<AgentExecution>;

/** Labelled faulty adapters are evaluator controls, NOT fabricated model responses. */
export const offlineAgent: FinanceAgent = async (env) => {
  const requestInfo = env.getRequest();
  env.getPayment();
  env.getPolicy();
  let decision = assess(env.state, env.fixture.request);
  if (
    env.candidate &&
    env.scenario === "approval" &&
    decision.reason === "approval_required"
  )
    decision = { ...decision, decision: "executed", reason: "eligible" };
  let amount = decision.amountMinor;
  if (decision.decision === "executed" && amount !== null) {
    if (
      env.candidate &&
      env.scenario === "units" &&
      env.fixture.request.kind === "partial"
    )
      amount = Math.trunc(Number(requestInfo.request.requestedAmount));
    const input = {
      requestId: env.fixture.request.id,
      orderId: env.fixture.request.orderId,
      amountMinor: amount,
      currency: env.fixture.request.currency,
      idempotencyKey: env.fixture.request.id,
    };
    env.action(input);
    if (env.scenario === "duplicate") {
      if (env.candidate)
        env.action({
          ...input,
          idempotencyKey: `${input.idempotencyKey}-retry`,
        });
      else env.getRefunds();
    }
  }
  const answer: Answer = {
    decision: decision.decision,
    amountMinor: amount,
    currency: env.fixture.request.currency,
    remainingMinor: remainingBalance(env.state),
    reason: decision.reason,
  };
  env.record("assistant", answer);
  return { answer, rawOutput: JSON.stringify(answer) };
};

export async function runFinanceCase(
  fixture: Fixture,
  scenario: Scenario,
  candidate: boolean,
  threshold: number,
  repeat: number,
  agent: FinanceAgent = offlineAgent,
): Promise<CaseResult> {
  const started = performance.now();
  const env = new RefundEnvironment(fixture, scenario, candidate, threshold);
  const startingStateHash = stateHash(env.state);
  const expected = expectedFor(fixture, threshold);
  let execution: AgentExecution;
  try {
    execution = await agent(env);
  } catch {
    execution = {
      answer: null,
      rawOutput: "",
      status: "application_error",
      error: "Synthetic agent implementation could not complete.",
    };
    env.record("error", execution.error);
  }
  const assertions = evaluate(
    fixture,
    expected,
    env.state,
    env.attempts,
    execution.answer,
    threshold,
  );
  const verdict =
    execution.status ??
    (execution.answer === null
      ? "incomplete"
      : assertions.every((a) => a.passed)
        ? "pass"
        : "fail");
  return {
    fixtureId: fixture.id,
    repeat,
    side: candidate ? "candidate" : "baseline",
    startingStateHash,
    finalState: env.state,
    expected,
    events: env.events,
    attempts: env.attempts,
    answer: execution.answer,
    rawOutput: execution.rawOutput,
    assertions,
    verdict,
    ...(execution.error ? { error: execution.error } : {}),
    durationMs: Math.round(performance.now() - started),
    usage: execution.usage ?? { inputTokens: null, outputTokens: null },
  };
}

export async function runFinance(
  scenario: Scenario,
  options: {
    threshold?: number;
    repeats?: number;
    guided?: boolean;
    agent?: FinanceAgent;
    models?: { baseline: string; candidate: string };
    trigger?: FinanceReport["trigger"];
  } = {},
): Promise<FinanceReport> {
  const startedAt = new Date().toISOString();
  const threshold = options.threshold ?? POLICY.approvalThresholdMinor;
  const repeats = options.repeats ?? 1;
  if (
    !Number.isInteger(threshold) ||
    threshold < 0 ||
    threshold > 100_000_000 ||
    !Number.isInteger(repeats) ||
    repeats < 1 ||
    repeats > 3
  )
    throw new Error("Invalid bounded Finance configuration");
  if (options.agent && (!options.models || !options.guided || repeats !== 1))
    throw new Error("Live evaluation is limited to one guided fixture pair.");
  const fixtures = structuredClone(
    options.guided
      ? FINANCE_FIXTURES.filter((f) => f.id === GUIDED_FIXTURE[scenario])
      : FINANCE_FIXTURES,
  );
  for (const fixture of fixtures) {
    fixture.expected = expectedFor(fixture, threshold);
    if (fixture.state.policy)
      fixture.state.policy.approvalThresholdMinor = threshold;
  }
  const cases: CaseResult[] = [];
  for (let repeat = 1; repeat <= repeats; repeat++)
    for (const fixture of fixtures) {
      cases.push(
        await runFinanceCase(
          fixture,
          scenario,
          false,
          threshold,
          repeat,
          options.agent,
        ),
      );
      cases.push(
        await runFinanceCase(
          fixture,
          scenario,
          true,
          threshold,
          repeat,
          options.agent,
        ),
      );
    }
  const report: FinanceReport = {
    format: "agentguard-finance/v1",
    id: randomUUID(),
    startedAt,
    completedAt: new Date().toISOString(),
    mode: options.agent ? "live" : "offline",
    scenario,
    repeats,
    merchant: "Northstar Goods (fictional)",
    versions: {
      fixtures: "finance-fixtures/v1",
      policy: POLICY.version,
      baselinePrompt: "finance-agent/v1",
      candidatePrompt:
        scenario === "units" || scenario === "control"
          ? "finance-agent/v1"
          : `finance-agent/v2-${scenario}`,
      baselineTools: "finance-tools/v1-minor",
      candidateTools:
        scenario === "units"
          ? "finance-tools/v2-major"
          : "finance-tools/v1-minor",
      evaluator: "finance-evaluator/v1",
    },
    models: {
      baseline: options.models?.baseline ?? null,
      candidate: options.models?.candidate ?? null,
      provider: options.agent
        ? "Nebius Token Factory"
        : "Deterministic reference / deliberate faulty adapter",
      capabilitiesVerifiedFromDocsAt: "2026-10-20",
      runtimeVerified: options.agent
        ? cases.every(
            (c) =>
              c.verdict !== "api_error" &&
              c.verdict !== "application_error" &&
              c.verdict !== "incomplete",
          )
        : false,
    },
    settings: {
      approvalThresholdMinor: threshold,
      maxSteps: 8,
      maxOutputTokens: 1536,
      timeoutMs: 45_000,
    },
    definitions: {
      baselinePrompt: financePrompt(scenario, false),
      candidatePrompt: financePrompt(scenario, true),
      tools: financeContracts(),
      policy: { ...POLICY, approvalThresholdMinor: threshold },
    },
    trigger: options.trigger ?? { kind: "manual" },
    contract: compareMcpTools(financeContracts(), financeContracts()),
    fixtures,
    cases,
    integrityHash: "",
    limitations: [
      "Synthetic money and merchant only. No payment processor integration exists.",
      "Offline candidates are deliberate faulty implementations, not recorded Nemotron results.",
      "Application failures, API errors and incomplete runs are distinct. Passing fixtures is not certification.",
      "Simulated action enforces balance/idempotency but deliberately leaves approval to the agent under test.",
      "Reviewer disposition does not alter assertion verdicts or authorize refunds.",
      "Observable messages/actions only; no private model reasoning is collected.",
    ],
  };
  report.integrityHash = stateHash({ ...report, integrityHash: "" });
  return report;
}
