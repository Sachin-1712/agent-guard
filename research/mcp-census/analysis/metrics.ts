import { diffInputSchemas, diffToolLists, type SchemaChange, type ToolChange } from "../src/diff.ts";
import type { Json, ToolFingerprint } from "../src/hash.ts";

// Every number in the report is computed here, from recorded probes only.
// Pure functions: no file access, so the definitions can be tested directly.

// 14 runs were planned. Collection was stopped by hand on 2026-12-26 after 13,
// so the window is frozen there. Every output states both numbers.
export const PLANNED_RUNS = 14;
export const WINDOW_RUNS = 13;
export const STUDY_PROBE_VERSION = "0.4.0";

export type Run = { run_id: string; started_at: string; probe_version: string };

export type Rec = {
  run_id: string;
  server_id: string;
  outcome: string;
  reachable: boolean;
  http_status: number | null;
  error: string | null;
  init_ms: number | null;
  tools: ToolFingerprint[] | null;
  tools_truncated: boolean | null;
};

export type State = "working" | "unreachable" | "failing" | "not_measurable";

/** The study window: the first 13 runs on the study's probe version. */
export function selectWindow(runs: Run[]): Run[] {
  return runs
    .filter((r) => r.probe_version === STUDY_PROBE_VERSION)
    .sort((a, b) => a.started_at.localeCompare(b.started_at))
    .slice(0, WINDOW_RUNS);
}

// Imunify360 answers bots with a JSON 403, which the probe filed under
// auth_required. Its message says plainly that it is bot protection.
const BOT_PROTECTION = /bot-protection/i;

/**
 * What one probe says about the server:
 *   working         handshake and tools/list both succeeded
 *   unreachable     no HTTP response at all (DNS, TLS, connection, timeout)
 *   failing         it answered, but a stock client gets no tool list
 *   not_measurable  it refused this probe in particular (bot challenge, rate
 *                   limit), so nothing is known about what an agent would see
 */
export function stateOf(r: Rec): State {
  if (r.outcome === "ok") return "working";
  if (r.outcome === "bot_challenge" || r.outcome === "rate_limited") return "not_measurable";
  if (r.outcome === "auth_required" && BOT_PROTECTION.test(r.error ?? "")) return "not_measurable";
  return r.reachable ? "failing" : "unreachable";
}

/** Linear interpolation between closest ranks (same as numpy's default). */
export function quantile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  return sorted[lo] + (sorted[Math.ceil(pos)] - sorted[lo]) * (pos - lo);
}

export type Share = { count: number; of: number; pct: number; ci95: [number, number] };

/** A proportion with its 95% Wilson interval, which behaves near 0% and 100%. */
export function share(count: number, of: number): Share {
  if (of === 0) return { count, of, pct: 0, ci95: [0, 100] };
  const z = 1.959964;
  const p = count / of;
  const mid = (p + (z * z) / (2 * of)) / (1 + (z * z) / of);
  const half = (z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of))) / (1 + (z * z) / of);
  const round = (x: number) => Math.round(x * 1000) / 10;
  return { count, of, pct: round(p), ci95: [round(Math.max(0, mid - half)), round(Math.min(1, mid + half))] };
}

export type ToolEvent = {
  server_id: string;
  /** Start of the first run that saw the change. */
  seen_at: string;
  run_index: number;
  change: ToolChange;
  /** Only for input_schema_changed. */
  detail?: SchemaChange[];
  breaking: boolean;
};

/** Removing or renaming a tool breaks a caller; a schema change may. */
export function isBreaking(change: ToolChange, detail: SchemaChange[] = []): boolean {
  if (change.kind === "removed" || change.kind === "renamed") return true;
  return change.kind === "input_schema_changed" && detail.some((d) => d.breaking);
}

export function analyse(allRuns: Run[], allRecs: Rec[], blob: (hash: string) => Json) {
  const window = selectWindow(allRuns);
  const index = new Map(window.map((r, i) => [r.run_id, i]));
  const byServer = new Map<string, Rec[]>();
  for (const rec of allRecs) {
    if (!index.has(rec.run_id)) continue;
    byServer.set(rec.server_id, [...(byServer.get(rec.server_id) ?? []), rec]);
  }
  const at = (r: Rec) => index.get(r.run_id) as number;
  for (const recs of byServer.values()) recs.sort((a, b) => at(a) - at(b));

  // Servers that asked for a login on the first run were not followed.
  const gated = [...byServer.values()].filter((recs) => at(recs[0]) === 0 && recs[0].outcome === "auth_required");
  const panel = [...byServer].filter(([, recs]) => !gated.includes(recs));
  const n = panel.length;
  const count = (test: (recs: Rec[]) => boolean) => share(panel.filter(([, recs]) => test(recs)).length, n);
  const states = (recs: Rec[]) => recs.map(stateOf);

  // ---- availability
  const uptimes = panel.map(([server_id, recs]) => {
    const measurable = states(recs).filter((s) => s !== "not_measurable");
    const working = measurable.filter((s) => s === "working").length;
    return { server_id, measurable: measurable.length, working, uptime: measurable.length ? working / measurable.length : null };
  });
  const measured = uptimes.filter((u) => u.uptime !== null);
  const lastFailure = new Map<string, number>();
  for (const [, recs] of panel) {
    if (states(recs).some((s) => s === "working" || s === "not_measurable")) continue;
    const last = recs[recs.length - 1];
    const key = last.http_status !== null ? `HTTP ${last.http_status}` : last.outcome;
    lastFailure.set(key, (lastFailure.get(key) ?? 0) + 1);
  }
  const everWorked = new Set(uptimes.filter((u) => u.working > 0).map((u) => u.server_id));

  const availability = {
    unreachable_at_least_once: count((r) => states(r).includes("unreachable")),
    unreachable_on_two_or_more_runs: count((r) => states(r).filter((s) => s === "unreachable").length >= 2),
    unreachable_every_run: count((r) => states(r).every((s) => s === "unreachable")),
    worked_every_measurable_run: share(measured.filter((u) => u.uptime === 1).length, measured.length),
    worked_sometimes: share(measured.filter((u) => u.working > 0 && u.working < u.measurable).length, measured.length),
    never_worked: share(measured.filter((u) => u.working === 0).length, measured.length),
    never_worked_reasons: Object.fromEntries([...lastFailure].sort((a, b) => b[1] - a[1])),
    never_measurable: count((r) => states(r).every((s) => s === "not_measurable")),
  };

  // ---- per run. Servers that work on other runs but are unreachable together
  // on one run suggest a network fault near the probe, not separate outages.
  const per_run = window.map((run, i) => {
    const recs = panel.flatMap(([, rs]) => rs.filter((r) => at(r) === i));
    const tally = (s: State) => recs.filter((r) => stateOf(r) === s).length;
    return {
      started_at: run.started_at,
      probed: recs.length,
      working: tally("working"),
      failing: tally("failing"),
      unreachable: tally("unreachable"),
      not_measurable: tally("not_measurable"),
      unreachable_but_worked_on_another_run: recs
        .filter((r) => stateOf(r) === "unreachable" && everWorked.has(r.server_id))
        .map((r) => r.server_id),
    };
  });

  // ---- latency: one value per server, so every server counts once
  const init = (recs: Rec[]) => recs.flatMap((r) => (r.outcome === "ok" && r.init_ms !== null ? [r.init_ms] : []));
  const serverMedians = panel.flatMap(([, recs]) => quantile(init(recs), 0.5) ?? []);
  const pooled = panel.flatMap(([, recs]) => init(recs));
  const ms = (v: number | null) => (v === null ? null : Math.round(v));
  const latency = {
    servers: serverMedians.length,
    median_ms: ms(quantile(serverMedians, 0.5)),
    p95_ms: ms(quantile(serverMedians, 0.95)),
    handshakes: pooled.length,
    all_handshakes_median_ms: ms(quantile(pooled, 0.5)),
    all_handshakes_p95_ms: ms(quantile(pooled, 0.95)),
    server_medians_ms: serverMedians.sort((a, b) => a - b),
  };

  // ---- tool changes: each working run against the server's previous working
  // run, so a gap in between does not hide a change or invent one.
  const events: ToolEvent[] = [];
  let comparable = 0;
  for (const [server_id, recs] of panel) {
    const lists = recs.filter((r) => r.outcome === "ok" && r.tools !== null && !r.tools_truncated);
    if (lists.length >= 2) comparable++;
    for (let i = 1; i < lists.length; i++) {
      for (const change of diffToolLists(lists[i - 1].tools ?? [], lists[i].tools ?? [])) {
        const detail =
          change.kind === "input_schema_changed"
            ? diffInputSchemas(blob(change.before), blob(change.after))
            : undefined;
        const run_index = at(lists[i]);
        events.push({
          server_id,
          seen_at: window[run_index].started_at,
          run_index,
          change,
          ...(detail ? { detail } : {}),
          breaking: isBreaking(change, detail),
        });
      }
    }
  }
  const servers = (list: ToolEvent[]) => new Set(list.map((e) => e.server_id)).size;
  const callable = events.filter((e) => ["added", "removed", "renamed", "input_schema_changed"].includes(e.change.kind));
  const kinds = ["added", "removed", "renamed", "input_schema_changed", "output_schema_changed", "description_changed"] as const;
  const perServer = new Map<string, number>();
  for (const e of events) perServer.set(e.server_id, (perServer.get(e.server_id) ?? 0) + 1);

  const changes = {
    comparable_servers: comparable,
    any_change: share(servers(events), comparable),
    tool_list_or_input_schema_change: share(servers(callable), comparable),
    breaking: share(servers(events.filter((e) => e.breaking)), comparable),
    by_kind: Object.fromEntries(
      kinds.map((k) => {
        const list = events.filter((e) => e.change.kind === k);
        return [k, { changes: list.length, servers: servers(list) }];
      }),
    ),
    breaking_changes: events.filter((e) => e.breaking).length,
    total_changes: events.length,
    largest_share_from_one_server: share(Math.max(0, ...perServer.values()), events.length),
    cumulative_servers_changed: window.map((_, i) => servers(callable.filter((e) => e.run_index <= i))),
  };

  return {
    status: window.length === WINDOW_RUNS ? ("final" as const) : ("interim" as const),
    window: {
      runs: window.length,
      planned_runs: PLANNED_RUNS,
      first_run: window[0]?.started_at ?? null,
      last_run: window.at(-1)?.started_at ?? null,
    },
    sample: { listed: byServer.size, login_required_on_first_run: gated.length, followed: n, with_measurable_runs: measured.length },
    availability,
    per_run,
    latency,
    changes,
    breaking_events: events.filter((e) => e.breaking),
    /** Limits, patterns and the like: not auto-classified, needs a human read. */
    review_events: events
      .filter((e) => !e.breaking && e.detail?.some((d) => d.kind === "other_changed"))
      .map((e) => ({ ...e, detail: e.detail?.filter((d) => d.kind === "other_changed") })),
  };
}

export type Results = ReturnType<typeof analyse>;
