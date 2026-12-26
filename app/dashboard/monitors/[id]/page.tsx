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
    <div className="panel px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 truncate font-mono text-sm text-ink">{value}</p>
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
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
      <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
        ← Monitors
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-3xl font-semibold tracking-tight text-ink">{m.name}</h1>
            <span className="shrink-0 border border-line px-1.5 py-0.5 font-mono text-xs text-muted">
              {m.type}
            </span>
            {m.type === "mcp" ? (
              <span className="shrink-0 border border-warning/40 bg-warning-soft px-1.5 py-0.5 font-mono text-xs text-warning">
                experimental
              </span>
            ) : null}
          </div>
          <p className="mt-1 truncate font-mono text-xs text-muted">{m.url}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <form action={runCheck}>
            <input type="hidden" name="id" value={m.id} />
            <button
              type="submit"
              className="btn btn-navy"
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
                className="btn-quiet"
              >
                Re-baseline
              </button>
            </form>
          ) : null}
          <form action={deleteMonitor}>
            <input type="hidden" name="id" value={m.id} />
            <button
              type="submit"
              className="btn-quiet text-breaking hover:border-breaking"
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
        <p className="mt-4 border border-info/40 bg-info-soft px-4 py-3 text-sm text-info">
          No baseline yet. Run the first check to capture one — there is nothing to
          compare against until then.
        </p>
      ) : m.baseline_hash === latest?.schema_hash ? (
        <p className="mt-4 border border-ok/40 bg-ok-soft px-4 py-3 text-sm text-ok">
          Live schema matches the baseline captured {formatTimestamp(m.baseline_captured_at)}.
        </p>
      ) : null}

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-ink">Drift events</h2>
        {drifts.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No drift detected yet.</p>
        ) : (
          <ul className="mt-4 flex flex-col gap-4">
            {drifts.map((event) => (
              <li key={event.id} className="panel">
                <div className="flex items-center gap-3 border-b border-line px-5 py-3">
                  <SeverityChip severity={event.severity} />
                  <span className="text-sm text-ink">
                    {event.changes.length} change{event.changes.length === 1 ? "" : "s"}
                  </span>
                  <span className="ml-auto text-xs text-muted">
                    {formatTimestamp(event.detected_at)}
                  </span>
                </div>
                <ul className="divide-y divide-line">
                  {event.changes.map((change) => (
                    <li
                      key={`${event.id}-${change.path}`}
                      className="flex flex-wrap items-center gap-3 px-5 py-2.5"
                    >
                      <SeverityChip severity={change.severity} />
                      <code className="font-mono text-xs text-ink">{change.path}</code>
                      <span className="text-xs text-muted">{change.note}</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-ink">Check history</h2>
        {checks.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No checks run yet.</p>
        ) : (
          <div className="mt-4 panel overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Result</th>
                  <th className="px-4 py-2.5 font-medium">HTTP</th>
                  <th className="px-4 py-2.5 font-medium">Latency</th>
                  <th className="px-4 py-2.5 font-medium">Fields</th>
                  <th className="px-4 py-2.5 font-medium">Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {checks.map((check) => (
                  <tr key={check.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted">
                      {formatTimestamp(check.created_at)}
                    </td>
                    <td className="px-4 py-2.5">
                      {check.status === "success" ? (
                        <span className="text-ok">success</span>
                      ) : (
                        <span className="text-breaking" title={check.error ?? undefined}>
                          error
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted">{check.http_status ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted">
                      {check.latency_ms === null ? "—" : `${check.latency_ms}ms`}
                    </td>
                    <td className="px-4 py-2.5 text-muted">{check.field_count ?? "—"}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted">
                      {check.schema_hash ? `${check.schema_hash.slice(0, 12)}…` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {checks.some((c) => c.status === "error") ? (
          <p className="mt-3 text-xs text-muted">
            Latest error: {checks.find((c) => c.status === "error")?.error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
