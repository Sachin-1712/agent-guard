import { runCompatibility } from "../lib/compatibility/runner";
import { isScenarioId } from "../lib/compatibility/fixtures";
import {
  createNemotronModel,
  liveConfiguration,
  runModelCase,
} from "../lib/compatibility/nebius";

async function main() {
  const scenario =
    process.argv.find((arg) => arg.startsWith("--scenario="))?.split("=")[1] ??
    "semantic-change";
  if (!isScenarioId(scenario)) throw new Error("Unknown scenario.");
  const live = process.argv.includes("--live");
  const config = liveConfiguration();
  if (live && !config.enabled) throw new Error(config.reason);
  // --live is explicit consent to the documented, bounded synthetic suite.
  const model = live ? createNemotronModel() : undefined;
  const report = await runCompatibility(
    scenario,
    model
      ? {
          model: config.model,
          liveRunner: (task, variant, candidate) =>
            runModelCase(task, variant, candidate, model),
        }
      : {},
  );
  console.log(JSON.stringify(report, null, 2));
  // A failed candidate is an expected, useful test result. Runtime errors aren't.
  if (report.verdict === "error") process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Demo could not complete.",
  );
  process.exitCode = 1;
});
