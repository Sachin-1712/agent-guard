"use server";

import { isScenarioId } from "@/lib/compatibility/fixtures";
import { runCompatibility, type RunReport } from "@/lib/compatibility/runner";
import {
  createNemotronModel,
  liveConfiguration,
  runModelCase,
} from "@/lib/compatibility/nebius";
import { compareMcpTools, type ContractComparison } from "@/lib/mcp-contract";
import { z } from "zod";
import type { McpToolContract } from "@/lib/mcp-contract";

type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };
// Local process budget, not a production/distributed rate limiter.
let liveInFlight = false;
let lastLiveStart = 0;

export async function runSuite(
  scenario: unknown,
  mode: unknown,
  consent: unknown,
): Promise<ActionResult<RunReport>> {
  if (!isScenarioId(scenario) || (mode !== "simulation" && mode !== "live"))
    return {
      ok: false,
      error: "Choose a supported fixture and execution mode.",
    };
  if (mode === "simulation")
    return { ok: true, data: await runCompatibility(scenario) };
  if (consent !== true)
    return {
      ok: false,
      error: "Confirm credit usage before running live inference.",
    };
  const config = liveConfiguration();
  if (!config.enabled) return { ok: false, error: config.reason };
  if (liveInFlight || Date.now() - lastLiveStart < 30_000)
    return {
      ok: false,
      error:
        "A live suite is running or cooling down. Wait 30 seconds before starting another.",
    };
  liveInFlight = true;
  lastLiveStart = Date.now();
  try {
    const model = createNemotronModel();
    return {
      ok: true,
      data: await runCompatibility(scenario, {
        liveRunner: (task, variant, candidate) =>
          runModelCase(task, variant, candidate, model),
        model: config.model,
      }),
    };
  } catch {
    return {
      ok: false,
      error: "Could not start live inference. Check the server configuration.",
    };
  } finally {
    liveInFlight = false;
  }
}

const ToolDocument = z
  .array(
    z
      .object({
        name: z.string().min(1).max(128),
        description: z.string().max(10_000).optional(),
        inputSchema: z.record(z.string(), z.json()),
        outputSchema: z.record(z.string(), z.json()).optional(),
        annotations: z.record(z.string(), z.json()).optional(),
      })
      .strict(),
  )
  .max(200);

export async function compareContracts(
  before: unknown,
  after: unknown,
): Promise<ActionResult<ContractComparison>> {
  if (
    typeof before !== "string" ||
    typeof after !== "string" ||
    before.length + after.length > 100_000
  )
    return {
      ok: false,
      error: "Paste two tool arrays totaling at most 100 KB.",
    };
  try {
    const baseline = ToolDocument.parse(
      JSON.parse(before),
    ) as McpToolContract[];
    const candidate = ToolDocument.parse(
      JSON.parse(after),
    ) as McpToolContract[];
    return { ok: true, data: compareMcpTools(baseline, candidate) };
  } catch {
    return {
      ok: false,
      error:
        "Invalid tool contracts. Supply JSON arrays with unique names and inputSchema objects, within the size and nesting limits.",
    };
  }
}
