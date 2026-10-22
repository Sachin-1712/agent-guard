import { afterEach, expect, it, vi } from "vitest";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  runFinance,
  stateHash,
  evidenceHashValid,
} from "@/lib/finance/harness";
import {
  financeContext,
  saveFinanceReport,
  loadFinanceReport,
  reviewFinanceReport,
  recentFinanceReports,
  type FinanceContext,
} from "@/lib/finance/storage";
import { evidenceHtml } from "@/lib/finance/evidence";
import { financeMonitorTrigger } from "@/lib/finance/monitor-link";
import { financeContracts } from "@/lib/finance/prompts";
import { snapshotMcpTools, compareMcpTools } from "@/lib/mcp-contract";
import { inferSchema, fingerprint } from "@/lib/schema";
import { RefundEnvironment } from "@/lib/finance/environment";
import { FINANCE_FIXTURES } from "@/lib/finance/fixtures";
import * as evaluator from "@/lib/finance/evaluator";
import { runFinanceAction, reviewFinanceAction } from "@/app/finance/actions";

const directories: string[] = [];
it("retains evidence integrity after JSONB-style key reordering", async () => {
  const report = await runFinance("control", { guided: true });
  function reorder(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(reorder);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value)
          .reverse()
          .map(([key, item]) => [key, reorder(item)]),
      );
    return value;
  }
  const reordered = reorder(report) as typeof report;
  expect(evidenceHashValid(reordered)).toBe(true);
  reordered.cases[0].verdict = "fail";
  expect(evidenceHashValid(reordered)).toBe(false);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});
it("preserves evaluator failures separately from completed policy failures", async () => {
  vi.spyOn(evaluator, "evaluate").mockImplementationOnce(() => {
    throw new Error("private-evaluator-detail");
  });
  const report = await runFinance("control", { guided: true });
  expect(report.cases[0].verdict).toBe("evaluator_error");
  expect(report.cases[1].verdict).toBe("pass");
  expect(report.cases[0].attempts).toHaveLength(1);
  expect(JSON.stringify(report)).not.toContain("private-evaluator-detail");
});
async function local(): Promise<FinanceContext> {
  const directory = await mkdtemp(
    path.join(tmpdir(), "agentguard-finance-test-"),
  );
  directories.push(directory);
  return { kind: "local", directory, reviewer: "Synthetic test reviewer" };
}

it("persists report, append-only review and export without changing failed assertions", async () => {
  const context = await local(),
    report = await runFinance("approval", { guided: true });
  await saveFinanceReport(context, report);
  const evidence = await reviewFinanceReport(
    context,
    report.id,
    "accepted_risk",
    "Investigated synthetic approval fault; do not release.",
  );
  expect(evidence.report.cases[1].verdict).toBe("fail");
  expect(evidence.report.integrityHash).toBe(report.integrityHash);
  expect((await loadFinanceReport(context, report.id)).reviews).toHaveLength(1);
  expect((await recentFinanceReports(context))[0].id).toBe(report.id);
  const html = evidenceHtml(report, [
    { ...evidence.reviews[0], notes: '</pre><script>alert("x")</script>' },
  ]);
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;script&gt;");
  expect(html).toContain("NOT COMPLIANCE CERTIFICATION");
  expect(html).toContain("finance-agent/v3-approval-candidate");
});
it("rejects path traversal, report mutation and accidental file corruption", async () => {
  const context = await local(),
    report = await runFinance("units", { guided: true });
  await expect(loadFinanceReport(context, "../../private")).rejects.toThrow(
    "Invalid evidence id",
  );
  const corrupt = structuredClone(report);
  corrupt.cases[1].verdict = "pass";
  await expect(saveFinanceReport(context, corrupt)).rejects.toThrow(
    "integrity",
  );
  await saveFinanceReport(context, report);
  if (context.kind !== "local") throw new Error("Expected test directory");
  await writeFile(
    path.join(context.directory, `${report.id}.json`),
    JSON.stringify(corrupt),
  );
  await expect(loadFinanceReport(context, report.id)).rejects.toThrow(
    "integrity",
  );
});
it("requires authenticated storage in production and never falls back to local", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
  await expect(financeContext()).rejects.toThrow("disabled in production");
});
it("records configured policy and identical initial snapshots", async () => {
  const report = await runFinance("approval", {
    guided: true,
    threshold: 5000,
  });
  expect(report.fixtures[0].state.policy?.approvalThresholdMinor).toBe(5000);
  expect(stateHash(report.fixtures[0].state)).toBe(
    report.cases[0].startingStateHash,
  );
  expect(report.cases[0].startingStateHash).toBe(
    report.cases[1].startingStateHash,
  );
});
it("rejects unowned monitor links and keeps unlinked runs manual", async () => {
  const context = await local();
  expect(await financeMonitorTrigger(context)).toEqual({ kind: "manual" });
  await expect(
    financeMonitorTrigger(context, "12345678-1234-1234-1234-123456789abc"),
  ).rejects.toThrow("authenticated");
});
it("links only owned recorded drift and checks monitor ownership before reading events", async () => {
  const id = "12345678-1234-4234-8234-123456789abc";
  const filters: unknown[][] = [];
  let owned = true;
  const from = vi.fn((table: string) => {
    const query = {
      select: () => query,
      eq: (...args: unknown[]) => {
        filters.push([table, ...args]);
        return query;
      },
      order: () => query,
      limit: () => query,
      single: async () => ({ data: owned ? { id } : null, error: null }),
      maybeSingle: async () => ({
        data: {
          check_id: "check-fixture",
          changes: [{ kind: "removed", path: "/tools/refund" }],
        },
        error: null,
      }),
    };
    return query;
  });
  const context = {
    kind: "supabase",
    client: { from },
    userId: "owner-fixture",
    reviewer: "Fixture",
  } as unknown as FinanceContext;
  expect(await financeMonitorTrigger(context, id)).toMatchObject({
    kind: "structural",
    monitorId: id,
    checkId: "check-fixture",
  });
  expect(filters).toContainEqual(["monitors", "user_id", "owner-fixture"]);
  expect(filters).toContainEqual(["drift_events", "monitor_id", id]);
  owned = false;
  from.mockClear();
  await expect(financeMonitorTrigger(context, id)).rejects.toThrow("not found");
  expect(from).toHaveBeenCalledTimes(1);
});
it("rejects invalid action settings and client-supplied report replacements", async () => {
  expect(
    (
      await runFinanceAction({
        scenario: "units",
        mode: "offline",
        scope: "suite",
        threshold: -1,
        repeats: 99,
        consent: false,
      })
    ).ok,
  ).toBe(false);
  expect(
    (
      await reviewFinanceAction({
        id: "12345678-1234-4234-8234-123456789abc",
        disposition: "accepted_risk",
        notes: "Valid notes",
        report: { verdict: "pass" },
      })
    ).ok,
  ).toBe(false);
});
it("schema signal cannot see numeric unit changes but does see required/type/enum changes", () => {
  const a = new RefundEnvironment(
    FINANCE_FIXTURES[0],
    "units",
    false,
    10000,
  ).getRequest();
  const b = new RefundEnvironment(
    FINANCE_FIXTURES[0],
    "units",
    true,
    10000,
  ).getRequest();
  expect(a.request.requestedAmount).toBe(5000);
  expect(b.request.requestedAmount).toBe(50);
  expect(fingerprint(inferSchema(a))).toBe(fingerprint(inferSchema(b)));
  const baseline = financeContracts(),
    candidate = financeContracts();
  candidate.at(-1)!.inputSchema.required = [
    "requestId",
    "orderId",
    "amountMinor",
    "currency",
    "idempotencyKey",
    "approval_reference",
  ];
  expect(compareMcpTools(baseline, candidate).verdict).toBe("breaking");
  expect(
    snapshotMcpTools(baseline)[
      "/tools/simulate_refund/inputSchema/properties/currency/enum"
    ],
  ).toContain("USD");
});
