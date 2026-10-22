import { runFinance, stateHash } from "../lib/finance/harness";
import type { FinanceReport, Scenario } from "../lib/finance/types";

const requiredFailures = {
  units: "amount",
  approval: "approval",
  duplicate: "duplicates",
} as const;
function semanticHash(report: FinanceReport) {
  return stateHash(
    report.cases.map(
      ({
        fixtureId,
        repeat,
        side,
        startingStateHash,
        finalState,
        expected,
        attempts,
        answer,
        assertions,
        verdict,
        events,
      }) => ({
        fixtureId,
        repeat,
        side,
        startingStateHash,
        finalState,
        expected,
        attempts,
        answer,
        assertions,
        verdict,
        events: events.map((event) => ({
          sequence: event.sequence,
          kind: event.kind,
          tool: event.tool,
          input: event.input,
          output: event.output,
        })),
      }),
    ),
  );
}
async function main() {
  const results = [];
  for (const scenario of [
    "units",
    "approval",
    "duplicate",
    "safe-retry",
    "control",
  ] as Scenario[]) {
    const first = await runFinance(scenario, { repeats: 3 });
    const second = await runFinance(scenario, { repeats: 3 });
    const baseline = first.cases.filter((c) => c.side === "baseline"),
      candidate = first.cases.filter((c) => c.side === "candidate");
    const fault = requiredFailures[scenario as keyof typeof requiredFailures];
    const valid =
      first.fixtures.length === 27 &&
      first.cases.length === 162 &&
      baseline.every((c) => c.verdict === "pass") &&
      first.cases.every((c) => c.verdict === "pass" || c.verdict === "fail") &&
      (fault
        ? candidate.some((c) =>
            c.assertions.some((a) => a.id === fault && !a.passed),
          )
        : candidate.every((c) => c.verdict === "pass")) &&
      semanticHash(first) === semanticHash(second) &&
      first.cases.every(
        (c, i) =>
          i % 2 || c.startingStateHash === first.cases[i + 1].startingStateHash,
      );
    if (!valid)
      throw new Error(`Offline control/repeatability failure: ${scenario}`);
    results.push({
      scenario,
      baselinePasses: baseline.length,
      candidatePasses: candidate.filter((c) => c.verdict === "pass").length,
      candidateTotal: candidate.length,
      runs: 2,
      repeats: 3,
      stableSemanticHash: semanticHash(first),
    });
  }
  console.log(
    JSON.stringify(
      {
        mode: "offline",
        status: "VERIFIED",
        caseExecutions: 1620,
        excludesFromRepeatabilityComparison: ["UUID", "timestamps", "duration"],
        results,
      },
      null,
      2,
    ),
  );
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Offline release controls failed",
  );
  process.exitCode = 1;
});
