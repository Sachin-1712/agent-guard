"use server";

import { z } from "zod";
import { runFinance } from "@/lib/finance/harness";
import {
  createFinanceModels,
  discoverFinanceModels,
  modelFinanceAgent,
  financeTokenBudget,
} from "@/lib/finance/nebius";
import {
  financeContext,
  loadFinanceReport,
  recentFinanceReports,
  reviewFinanceReport,
  saveFinanceReport,
} from "@/lib/finance/storage";
import { financeMonitorTrigger } from "@/lib/finance/monitor-link";
import { evidenceHtml } from "@/lib/finance/evidence";
import type { FinanceReport } from "@/lib/finance/types";

const RunInput = z
  .object({
    scenario: z.enum([
      "units",
      "approval",
      "duplicate",
      "safe-retry",
      "control",
    ]),
    mode: z.enum(["offline", "live"]),
    scope: z.enum(["guided", "suite"]),
    threshold: z.number().int().min(0).max(100_000_000),
    repeats: z.number().int().min(1).max(3),
    consent: z.boolean(),
    monitorId: z.string().uuid().optional(),
  })
  .strict();
let liveInFlight = false;
let liveLastStart = 0;
const message = (error: unknown) =>
  error instanceof Error ? error.message : "Finance action could not complete.";

export async function runFinanceAction(input: unknown) {
  const parsed = RunInput.safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      error:
        "Invalid Finance configuration. Choose a supported scenario and bounded threshold/repeats.",
    };
  const config = parsed.data;
  try {
    const context = await financeContext();
    const trigger = await financeMonitorTrigger(context, config.monitorId);
    let report: FinanceReport;
    if (config.mode === "live") {
      if (
        !config.consent ||
        config.scope !== "guided" ||
        config.repeats !== 1 ||
        config.monitorId
      )
        throw new Error(
          "Live calls require consent, one guided fixture pair, one repeat and no automatic monitor trigger.",
        );
      if (liveInFlight || Date.now() - liveLastStart < 30000)
        throw new Error(
          "Live suite is running or cooling down. Wait 30 seconds.",
        );
      liveInFlight = true;
      liveLastStart = Date.now();
      try {
        const models = await discoverFinanceModels();
        report = await runFinance(config.scenario, {
          guided: true,
          threshold: config.threshold,
          agent: modelFinanceAgent(createFinanceModels()),
          models,
          trigger,
          maxOutputTokens: financeTokenBudget(),
        });
      } finally {
        liveInFlight = false;
      }
    } else
      report = await runFinance(config.scenario, {
        guided: config.scope === "guided",
        threshold: config.threshold,
        repeats: config.repeats,
        trigger,
      });
    await saveFinanceReport(context, report);
    return {
      ok: true as const,
      evidence: { report, reviews: [] },
      history: await recentFinanceReports(context),
    };
  } catch (error) {
    return { ok: false as const, error: message(error) };
  }
}
export async function loadFinanceAction(id: unknown) {
  if (typeof id !== "string")
    return { ok: false as const, error: "Invalid report id" };
  try {
    return {
      ok: true as const,
      evidence: await loadFinanceReport(await financeContext(), id),
    };
  } catch (error) {
    return { ok: false as const, error: message(error) };
  }
}
export async function reviewFinanceAction(input: unknown) {
  const parsed = z
    .object({
      id: z.string().uuid(),
      disposition: z.enum(["investigate", "needs_changes", "accepted_risk"]),
      notes: z.string().trim().min(4).max(4000),
    })
    .strict()
    .safeParse(input);
  if (!parsed.success)
    return {
      ok: false as const,
      error:
        "Choose a reviewer disposition and provide 4–4,000 characters of notes.",
    };
  try {
    return {
      ok: true as const,
      evidence: await reviewFinanceReport(
        await financeContext(),
        parsed.data.id,
        parsed.data.disposition,
        parsed.data.notes,
      ),
    };
  } catch (error) {
    return { ok: false as const, error: message(error) };
  }
}
export async function exportFinanceAction(id: unknown, format: unknown) {
  if (typeof id !== "string" || (format !== "json" && format !== "html"))
    return {
      ok: false as const,
      error: "Choose a stored Finance report and JSON or HTML.",
    };
  try {
    const evidence = await loadFinanceReport(await financeContext(), id);
    return {
      ok: true as const,
      content:
        format === "json"
          ? JSON.stringify(evidence, null, 2)
          : evidenceHtml(evidence.report, evidence.reviews),
    };
  } catch (error) {
    return { ok: false as const, error: message(error) };
  }
}
