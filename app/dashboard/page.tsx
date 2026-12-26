import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { formatTimestamp, intervalLabel, type Monitor } from "@/lib/monitors";
import { getOrCreateDemoEndpoint } from "@/app/dashboard/demo-actions";
import { DemoCard } from "@/components/dashboard/demo-card";

export const metadata: Metadata = { title: "Monitors — AgentGuard" };

function StatusDot({ status }: { status: Monitor["last_status"] }) {
  const color =
    status === "success" ? "bg-ok" : status === "error" ? "bg-breaking" : "bg-line";
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`} />;
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const [{ data: monitors }, demo] = await Promise.all([
    supabase
      .from("monitors")
      .select(
        "id, name, type, url, check_interval_seconds, baseline_hash, baseline_captured_at, last_status, last_checked_at, created_at"
      )
      .order("created_at", { ascending: false }),
    getOrCreateDemoEndpoint(),
  ]);

  const rows = (monitors ?? []) as Monitor[];

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">Monitors</h1>
          <p className="mt-1 text-sm text-muted">
            {rows.length === 0
              ? "No monitors yet."
              : `${rows.length} monitor${rows.length === 1 ? "" : "s"}.`}
          </p>
        </div>
        <Link
          href="/dashboard/new"
          className="btn btn-navy"
        >
          New monitor
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="mt-8 border border-dashed border-line px-6 py-12 text-center">
          <p className="text-ink">Register your first dependency.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted">
            Point AgentGuard at a REST JSON endpoint or an MCP server. The first
            check learns a baseline; every check after that is compared against it.
          </p>
        </div>
      ) : (
        <ul className="mt-8 panel divide-y divide-line">
          {rows.map((monitor) => (
            <li key={monitor.id}>
              <Link
                href={`/dashboard/monitors/${monitor.id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-paper"
              >
                <StatusDot status={monitor.last_status} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-ink">{monitor.name}</span>
                    <span className="shrink-0 border border-line px-1.5 py-0.5 font-mono text-xs uppercase text-muted">
                      {monitor.type}
                    </span>
                  </div>
                  <p className="truncate font-mono text-xs text-muted">{monitor.url}</p>
                </div>
                <div className="hidden shrink-0 text-right sm:block">
                  <p className="text-xs text-muted">
                    {monitor.baseline_hash ? "Baseline set" : "No baseline yet"}
                  </p>
                  <p className="text-xs text-muted">
                    {monitor.last_checked_at
                      ? `Checked ${formatTimestamp(monitor.last_checked_at)}`
                      : intervalLabel(monitor.check_interval_seconds)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {demo ? <DemoCard endpoint={demo} /> : null}
    </div>
  );
}
