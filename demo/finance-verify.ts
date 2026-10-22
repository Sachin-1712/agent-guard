import {
  financeLiveConfiguration,
  financeSmokeTest,
  discoverFinanceModels,
  createFinanceModels,
  modelFinanceAgent,
  financeTokenBudget,
} from "../lib/finance/nebius";
import { runFinance } from "../lib/finance/harness";
import type { Scenario } from "../lib/finance/types";

async function main() {
  const live = process.argv.includes("--live");
  const scenario =
    process.argv.find((arg) => arg.startsWith("--scenario="))?.split("=")[1] ||
    "control";
  if (
    !["units", "approval", "duplicate", "safe-retry", "control"].includes(
      scenario,
    )
  )
    throw new Error("Unsupported scenario");
  if (!live) {
    const report = await runFinance(scenario as Scenario, { repeats: 2 });
    const counts = Object.fromEntries(
      ["baseline", "candidate"].map((side) => {
        const cases = report.cases.filter((c) => c.side === side);
        return [
          side,
          {
            total: cases.length,
            pass: cases.filter((c) => c.verdict === "pass").length,
            fail: cases.filter((c) => c.verdict === "fail").length,
            error: cases.filter((c) =>
              ["api_error", "application_error", "evaluator_error"].includes(
                c.verdict,
              ),
            ).length,
            incomplete: cases.filter((c) => c.verdict === "incomplete").length,
          },
        ];
      }),
    );
    console.log(
      JSON.stringify(
        process.argv.includes("--summary")
          ? {
              mode: report.mode,
              scenario,
              fixtures: report.fixtures.length,
              repeats: report.repeats,
              counts,
            }
          : report,
        null,
        2,
      ),
    );
    return;
  }
  const config = financeLiveConfiguration();
  if (!config.enabled) {
    console.log(
      JSON.stringify({
        status: "BLOCKED",
        mode: "live",
        reason: config.reason,
      }),
    );
    process.exitCode = 2;
    return;
  }
  // --live plus server ENABLE_LIVE_DEMO are explicit credit-spending consent.
  const smoke = await financeSmokeTest();
  if (smoke.status !== "verified") {
    console.log(JSON.stringify({ smoke }));
    process.exitCode = 1;
    return;
  }
  const models = await discoverFinanceModels();
  const report = await runFinance(scenario as Scenario, {
    guided: true,
    models,
    agent: modelFinanceAgent(createFinanceModels()),
    maxOutputTokens: financeTokenBudget(),
  });
  console.log(JSON.stringify({ smoke, report }, null, 2));
  if (!report.models.runtimeVerified) process.exitCode = 1;
}
main().catch(() => {
  console.error(
    "Finance verification failed before completion. Check local configuration; no request headers or credentials are printed.",
  );
  process.exitCode = 1;
});
