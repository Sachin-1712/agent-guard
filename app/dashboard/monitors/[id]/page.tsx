import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { formatTimestamp, intervalLabel, type Check, type DriftEvent, type Monitor } from "@/lib/monitors";
import { runCheck, acceptBaseline, deleteMonitor } from "@/app/dashboard/actions";
import { SeverityChip } from "@/components/dashboard/severity-chip";

export const metadata: Metadata = { title: "Monitor — AgentGuard" };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-900 bg-zinc-950/40 px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 truncate font-mono text-sm text-zinc-200">{value}</p>
    </div>
  );
}

export default async function MonitorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: monitor } = await supabase.from("monitors").select("*").eq("id", id).maybeSingle();
  if (!monitor) notFound();
  const m = monitor as Monitor;

  const [{ data: checkRows }, { data: driftRows }] = await Promise.all([
    supabase
      .from("checks")
      .select("id, monitor_id, status, http_status, latency_ms, schema_hash, field_count, error, created_at")
      .eq("monitor_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("drift_events")
      .select("id, monitor_id, check_id, severity, changes, detected_at")
      .eq("monitor_id", id)
      .order("detected_at", { ascending: false })
      .limit(20),
  ]);

  const checks = (checkRows ?? []) as Check[];
  const drifts = (driftRows ?? []) as DriftEvent[];
  const latest = checks[0];

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <Link href="/dashboard" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Monitors
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-2xl font-bold tracking-tight text-zinc-50">{m.name}</h1>
            <span className="shrink-0 rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-500">
              {m.type}
            </span>
            {m.type === "mcp" ? (
              <span className="shrink-0 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                experimental
              </span>
            ) : null}
          </div>
          <p className="mt-1 truncate font-mono text-xs text-zinc-500">{m.url}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <form action={runCheck}>
            <input type="hidden" name="id" value={m.id} />
            <button
              type="submit"
              className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
            >
              Run check
            </button>
          </form>
          {m.baseline_hash ? (
            <form action={acceptBaseline}>
              <input type="hidden" name="id" value={m.id} />
              <button
                type="submit"
                title="Re-learn the baseline from the current live schema"
                className="rounded-md border border-zinc-700 px-3 py-2 text-sm text-zinc-300 transition-colors hover:border-zinc-500 hover:text-zinc-100"
              >
                Re-baseline
              </button>
            </form>
          ) : null}
          <form action={deleteMonitor}>
            <input type="hidden" name="id" value={m.id} />
            <button
              type="submit"
              className="rounded-md border border-zinc-800 px-3 py-2 text-sm text-zinc-500 transition-colors hover:border-red-500/50 hover:text-red-300"
            >
              Delete
            </button>
          </form>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Status" value={m.last_status ?? "never checked"} />
        <Stat label="Baseline hash" value={m.baseline_hash ? `${m.baseline_hash.slice(0, 16)}…` : "—"} />
        <Stat label="Latest hash" value={latest?.schema_hash ? `${latest.schema_hash.slice(0, 16)}…` : "—"} />
        <Stat label="Interval" value={intervalLabel(m.check_interval_seconds)} />
      </div>

      {!m.baseline_hash ? (
        <p className="mt-4 rounded-md border border-sky-500/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-200">
          No baseline yet. Run the first check to capture one — there is nothing to
          compare against until then.
        </p>
      ) : m.baseline_hash === latest?.schema_hash ? (
        <p className="mt-4 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          Live schema matches the baseline captured {formatTimestamp(m.baseline_captured_at)}.
        </p>
      ) : null}

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-zinc-100">Drift events</h2>
        {drifts.length > 0 ? <Link href={`/finance?monitor=${encodeURIComponent(m.id)}`} className="mt-3 inline-block text-sm text-sky-300">Test Finance impact from recorded drift →</Link> : null}
        {drifts.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">No drift detected yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {drifts.map((event) => (
              <li key={event.id} className="rounded-lg border border-zinc-900 bg-zinc-950/40">
                <div className="flex items-center gap-3 border-b border-zinc-900 px-5 py-3">
                  <SeverityChip severity={event.severity} />
                  <span className="text-sm text-zinc-300">
                    {event.changes.length} change{event.changes.length === 1 ? "" : "s"}
                  </span>
                  <span className="ml-auto text-xs text-zinc-500">
                    {formatTimestamp(event.detected_at)}
                  </span>
                </div>
                <ul className="divide-y divide-zinc-900">
                  {event.changes.map((change) => (
                    <li
                      key={`${event.id}-${change.path}`}
                      className="flex flex-wrap items-center gap-3 px-5 py-2.5"
                    >
                      <SeverityChip severity={change.severity} />
                      <code className="font-mono text-xs text-zinc-200">{change.path}</code>
                      <span className="text-xs text-zinc-500">{change.note}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-zinc-100">Check history</h2>
        {checks.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">No checks run yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-zinc-900">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-zinc-900 text-xs uppercase text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Result</th>
                  <th className="px-4 py-2.5 font-medium">HTTP</th>
                  <th className="px-4 py-2.5 font-medium">Latency</th>
                  <th className="px-4 py-2.5 font-medium">Fields</th>
                  <th className="px-4 py-2.5 font-medium">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-900">
                {checks.map((check) => (
                  <tr key={check.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-zinc-400">
                      {formatTimestamp(check.created_at)}
                    </td>
                    <td className="px-4 py-2.5">
                      {check.status === "success" ? (
                        <span className="text-emerald-400">success</span>
                      ) : (
                        <span className="text-red-400" title={check.error ?? undefined}>
                          error
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-400">{check.http_status ?? "—"}</td>
                    <td className="px-4 py-2.5 text-zinc-400">
                      {check.latency_ms === null ? "—" : `${check.latency_ms}ms`}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-400">{check.field_count ?? "—"}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-500">
                      {check.schema_hash ? `${check.schema_hash.slice(0, 12)}…` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {checks.some((c) => c.status === "error") ? (
          <p className="mt-3 text-xs text-zinc-500">
            Latest error: {checks.find((c) => c.status === "error")?.error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
