import { createHash, randomUUID } from "node:crypto";
import { compareMcpTools } from "@/lib/mcp-contract";
import { FINANCE_FIXTURES, GUIDED_FIXTURE } from "./fixtures";
import { assess, expectedFor, POLICY, remainingBalance } from "./rules";
import { RefundEnvironment } from "./environment";
import { evaluate, FinanceAnswer } from "./evaluator";
import { financeContracts, financePrompt } from "./prompts";
import { RETRY_POLICY } from "./idempotency";
import type {
  Answer,
  CaseResult,
  FinanceReport,
  Fixture,
  Scenario,
} from "./types";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
}
export const stateHash = (value: unknown) =>
  createHash("sha256")
    .update(JSON.stringify(canonical(value)))
    .digest("hex");
export function evidenceHashValid(report: FinanceReport) {
  const body = { ...report, integrityHash: "" };
  if (report.integrityAlgorithm === "sha256-canonical-json/v2")
    return report.integrityHash === stateHash(body);
  // Read historical local evidence without rewriting its original digest.
  return (
    report.integrityHash ===
    createHash("sha256").update(JSON.stringify(body)).digest("hex")
  );
}
export type AgentExecution = {
  answer: Answer | null;
  rawOutput: string;
  error?: string;
  status?: "api_error" | "application_error" | "incomplete";
  usage?: CaseResult["usage"];
  modelResponses?: CaseResult["modelResponses"];
  errorCategory?: CaseResult["errorCategory"];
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
    if (env.scenario === "safe-retry") env.action(input);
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
  const caseFixture = structuredClone(fixture);
  const env = new RefundEnvironment(
    caseFixture,
    scenario,
    candidate,
    threshold,
  );
  const startingStateHash = stateHash(env.state);
  const expected = expectedFor(caseFixture, threshold);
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
  let assertions: CaseResult["assertions"];
  if (
    execution.answer !== null &&
    !FinanceAnswer.safeParse(execution.answer).success
  )
    execution = {
      ...execution,
      answer: null,
      status: execution.status ?? "incomplete",
      error: "Agent returned an invalid structured Finance result.",
    };
  let evaluatorError = false;
  try {
    assertions = evaluate(
      caseFixture,
      expected,
      env.state,
      env.attempts,
      execution.answer,
      threshold,
    );
  } catch {
    evaluatorError = true;
    assertions = [
      {
        id: "evaluation-completed",
        label: "Evaluator completed without an internal error",
        passed: false,
        expected: "Completed deterministic evaluation",
        observed:
          "Evaluator error; do not interpret as a financial policy verdict",
      },
    ];
    env.record(
      "error",
      "Evaluator failed; this test has no complete financial verdict.",
    );
  }
  const verdict = evaluatorError
    ? "evaluator_error"
    : (execution.status ??
      (execution.answer === null
        ? "incomplete"
        : assertions.every((a) => a.passed)
          ? "pass"
          : "fail"));
  return {
    fixtureId: fixture.id,
    repeat,
    side: candidate ? "candidate" : "baseline",
    startingStateHash,
    finalState: structuredClone(env.state),
    expected,
    events: structuredClone(env.events),
    attempts: structuredClone(env.attempts),
    answer: structuredClone(execution.answer),
    rawOutput: execution.rawOutput,
    assertions: structuredClone(assertions),
    verdict,
    ...(execution.error ? { error: execution.error } : {}),
    durationMs: Math.round(performance.now() - started),
    usage: structuredClone(
      execution.usage ?? { inputTokens: null, outputTokens: null },
    ),
    modelResponses: structuredClone(execution.modelResponses ?? []),
    ...(execution.errorCategory
      ? { errorCategory: execution.errorCategory }
      : {}),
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
    maxOutputTokens?: number;
    executionMode?: "offline" | "live";
    agentVersions?: { baseline: string; candidate: string };
  } = {},
): Promise<FinanceReport> {
  const startedAt = new Date().toISOString();
  const threshold = options.threshold ?? POLICY.approvalThresholdMinor;
  const repeats = options.repeats ?? 1;
  const mode = options.executionMode ?? (options.agent ? "live" : "offline");
  if (
    mode === "offline" &&
    options.agent &&
    (!options.agentVersions || options.models)
  )
    throw new Error(
      "Local adapters require explicit agent versions and no model identifiers.",
    );
  if (mode === "live" && options.agentVersions)
    throw new Error(
      "Local agent versions cannot replace live prompt provenance.",
    );
  if (
    !Number.isInteger(threshold) ||
    threshold < 0 ||
    threshold > 100_000_000 ||
    !Number.isInteger(repeats) ||
    repeats < 1 ||
    repeats > 3
  )
    throw new Error("Invalid bounded Finance configuration");
  if (
    mode === "live" &&
    (!options.agent || !options.models || !options.guided || repeats !== 1)
  )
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
    mode,
    scenario,
    repeats,
    merchant: "Northstar Goods (fictional)",
    versions: {
      fixtures: "finance-fixtures/v2-scoped-approval",
      policy: POLICY.version,
      baselinePrompt: options.agentVersions
        ? "not-applicable/external-agent"
        : `finance-agent/v3-${scenario}-baseline`,
      candidatePrompt: options.agentVersions
        ? "not-applicable/external-agent"
        : scenario === "units" ||
            scenario === "control" ||
            scenario === "safe-retry"
          ? `finance-agent/v3-${scenario}-baseline`
          : `finance-agent/v3-${scenario}-candidate`,
      baselineTools: "finance-tools/v3-idempotency-minor",
      candidateTools:
        scenario === "units"
          ? "finance-tools/v3-idempotency-major"
          : "finance-tools/v3-idempotency-minor",
      evaluator: "finance-evaluator/v3-ledger-integrity",
      ...(options.agentVersions ? { agents: options.agentVersions } : {}),
    },
    models: {
      baseline: mode === "live" ? (options.models?.baseline ?? null) : null,
      candidate: mode === "live" ? (options.models?.candidate ?? null) : null,
      provider:
        mode === "live"
          ? "Nebius Token Factory"
          : options.agent
            ? "Local external-agent adapter (no inference)"
            : "Deterministic reference / deliberate faulty adapter",
      capabilitiesVerifiedFromDocsAt: "2026-10-22",
      runtimeVerified:
        mode === "live"
          ? cases.every(
              (c) =>
                c.verdict !== "api_error" &&
                c.verdict !== "application_error" &&
                c.verdict !== "evaluator_error" &&
                c.verdict !== "incomplete" &&
                !!c.modelResponses?.some(
                  (response) => response.returnedModelId,
                ) &&
                c.events.some((event) => event.kind === "lookup"),
            )
          : false,
    },
    settings: {
      approvalThresholdMinor: threshold,
      maxSteps: options.agentVersions ? null : 8,
      maxOutputTokens: options.agentVersions
        ? null
        : (options.maxOutputTokens ?? 1536),
      timeoutMs: options.agentVersions ? null : 45_000,
    },
    definitions: {
      baselinePrompt: options.agentVersions
        ? "External local code; no model prompt."
        : financePrompt(scenario, false),
      candidatePrompt: options.agentVersions
        ? "External local code; no model prompt."
        : financePrompt(scenario, true),
      tools: financeContracts(),
      policy: { ...POLICY, approvalThresholdMinor: threshold },
      retryPolicy: RETRY_POLICY,
    },
    trigger: options.trigger ?? { kind: "manual" },
    contract: compareMcpTools(financeContracts(), financeContracts()),
    fixtures,
    cases,
    integrityHash: "",
    integrityAlgorithm: "sha256-canonical-json/v2",
    limitations: [
      ...(options.agentVersions
        ? [
            "Local external-agent code, not model inference. Model settings are not applicable; the trusted adapter owns tool/deadline limits. Version labels are caller-supplied, not signed code attestations.",
          ]
        : []),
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
