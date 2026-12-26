import assert from "node:assert/strict";
import { test } from "node:test";
import { availabilityChart, changeKindsChart, cumulativeChart, latencyChart } from "../analysis/charts.ts";
import { analyse, quantile, selectWindow, share, stateOf, type Rec, type Run } from "../analysis/metrics.ts";
import { applyReview } from "../analysis/review.ts";
import { fingerprintTool, type Json, type ToolDefinition } from "../src/hash.ts";

const run = (i: number, probe_version = "0.4.0"): Run => ({
  run_id: `r${i}`,
  started_at: `2026-01-${String(i).padStart(2, "0")}T00:00:00.000Z`,
  probe_version,
});

const rec = (server_id: string, i: number, over: Partial<Rec> = {}): Rec => ({
  run_id: `r${i}`,
  server_id,
  outcome: "ok",
  reachable: true,
  http_status: null,
  error: null,
  init_ms: 100,
  tools: [],
  tools_truncated: false,
  ...over,
});

const down: Partial<Rec> = { outcome: "timeout", reachable: false, tools: null, init_ms: null };
const notFound: Partial<Rec> = { outcome: "http_error", http_status: 404, tools: null, init_ms: null };
const noBlobs = (): Json => assert.fail("no blob expected");

test("the window is the first 13 runs on the study probe, in time order", () => {
  const runs = [run(20), run(1, "0.3.0"), ...Array.from({ length: 15 }, (_, i) => run(16 - i))];
  const w = selectWindow(runs);
  assert.equal(w.length, 13);
  assert.equal(w[0].run_id, "r2");
  assert.equal(w[12].run_id, "r14");
});

test("bot protection and rate limits are not measurable, a real 401 is failing", () => {
  assert.equal(stateOf(rec("a", 1, { outcome: "bot_challenge" })), "not_measurable");
  assert.equal(stateOf(rec("a", 1, { outcome: "rate_limited" })), "not_measurable");
  assert.equal(
    stateOf(rec("a", 1, { outcome: "auth_required", http_status: 403, error: "Access denied by Imunify360 bot-protection." })),
    "not_measurable",
  );
  assert.equal(stateOf(rec("a", 1, { outcome: "auth_required", http_status: 401, error: "unauthorized" })), "failing");
  assert.equal(stateOf(rec("a", 1, notFound)), "failing");
  assert.equal(stateOf(rec("a", 1, down)), "unreachable");
});

test("quantile interpolates and handles empty input", () => {
  assert.equal(quantile([4, 1, 3, 2], 0.5), 2.5);
  assert.equal(quantile([10, 20], 0.95), 19.5);
  assert.equal(quantile([], 0.5), null);
});

test("share gives a Wilson interval that stays inside 0-100", () => {
  assert.deepEqual(share(0, 10), { count: 0, of: 10, pct: 0, ci95: [0, 27.8] });
  assert.equal(share(5, 10).pct, 50);
});

test("availability separates blips, dead servers, dead endpoints and blocked probes", () => {
  const recs = [1, 2, 3].flatMap((i) => [
    rec("healthy", i),
    rec("blip", i, i === 2 ? down : {}),
    rec("dead", i, down),
    rec("gone", i, notFound),
    rec("blocked", i, { outcome: "bot_challenge", reachable: true, tools: null, init_ms: null }),
  ]);
  recs.push(rec("login", 1, { outcome: "auth_required", http_status: 401, tools: null, init_ms: null }));
  const r = analyse([run(1), run(2), run(3)], recs, noBlobs);
  assert.equal(r.status, "interim");
  assert.deepEqual(r.sample, { listed: 6, login_required_on_first_run: 1, followed: 5, with_measurable_runs: 4 });
  assert.equal(r.availability.unreachable_at_least_once.count, 2);
  assert.equal(r.availability.unreachable_on_two_or_more_runs.count, 1);
  assert.equal(r.availability.unreachable_every_run.count, 1);
  assert.equal(r.availability.worked_every_measurable_run.count, 1);
  assert.equal(r.availability.worked_sometimes.count, 1);
  assert.equal(r.availability.never_worked.count, 2);
  assert.deepEqual(r.availability.never_worked_reasons, { timeout: 1, "HTTP 404": 1 });
  assert.equal(r.availability.never_measurable.count, 1);
  assert.deepEqual(r.per_run[1].unreachable_but_worked_on_another_run, ["blip"]);
});

test("changes are found across a gap, classified, and counted per server", () => {
  const blobs = new Map<string, Json>();
  const tools = (...defs: ToolDefinition[]) =>
    defs.map((d) => {
      const f = fingerprintTool(d);
      blobs.set(f.input_schema_hash, d.inputSchema ?? null);
      return f;
    });
  const schema = (required: string[]): Json => ({ type: "object", properties: { q: { type: "string" } }, required });
  const recs = [
    rec("strict", 1, { tools: tools({ name: "find", inputSchema: schema([]) }) }),
    rec("strict", 2, down),
    rec("strict", 3, { tools: tools({ name: "find", inputSchema: schema(["q"]) }) }),
    rec("worded", 1, { tools: tools({ name: "t", description: "old" }) }),
    rec("worded", 2, { tools: tools({ name: "t", description: "new" }) }),
    rec("worded", 3, { tools: tools({ name: "t", description: "new" }) }),
    rec("once", 1),
    rec("once", 2, down),
    rec("once", 3, down),
  ];
  const r = analyse([run(1), run(2), run(3)], recs, (h) => blobs.get(h) ?? assert.fail(h));
  assert.equal(r.changes.comparable_servers, 2);
  assert.equal(r.changes.any_change.count, 2);
  assert.equal(r.changes.tool_list_or_input_schema_change.count, 1);
  assert.equal(r.changes.breaking.count, 1);
  assert.deepEqual(r.changes.cumulative_servers_changed, [0, 0, 1]);
  assert.equal(r.breaking_events[0].seen_at, run(3).started_at);

  for (const chart of [availabilityChart, latencyChart, changeKindsChart, cumulativeChart]) {
    const svg = chart(r);
    assert.match(svg, /INTERIM, 3 of 14 runs/);
    assert.match(svg, /n = \d+ servers/);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  }
});

test("a change nobody has read is reported, and verdicts are counted per server", () => {
  const run: Run = { run_id: "r", started_at: "2026-12-15T00:00:00Z", probe_version: "0.4.0" };
  const empty = analyse([run], [], () => null);
  const removed = (server_id: string) => ({
    server_id,
    seen_at: "2026-12-16T00:00:00Z",
    run_index: 1,
    change: { kind: "removed" as const, tool: "t" },
    breaking: true,
  });
  const results = {
    ...empty,
    changes: { ...empty.changes, comparable_servers: 10 },
    breaking_events: [removed("read"), removed("unread")],
  };
  const entry = { day: "2026-12-16", tools: ["t"], why: "" };
  const r = applyReview(results, [
    { ...entry, server_id: "read", verdict: "breaks" },
    { ...entry, server_id: "read", verdict: "harmless" },
    { ...entry, server_id: "other", verdict: "edge_case" },
  ]);
  assert.deepEqual(r.unread, ["unread 2026-12-16 t"]);
  assert.equal(r.breaks.count, 1);
  assert.equal(r.breaks_or_edge_case.count, 2);
});
