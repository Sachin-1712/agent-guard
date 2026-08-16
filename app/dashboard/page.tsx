import Link from "next/link";
import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { formatTimestamp, intervalLabel, type Monitor } from "@/lib/monitors";
import { getOrCreateDemoEndpoint } from "@/app/dashboard/demo-actions";
import { DemoCard } from "@/components/dashboard/demo-card";

export const metadata: Metadata = { title: "Monitors — AgentGuard" };

function StatusDot({ status }: { status: Monitor["last_status"] }) {
  const color =
    status === "success" ? "bg-emerald-400" : status === "error" ? "bg-red-400" : "bg-zinc-600";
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
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-50">Monitors</h1>
          <p className="mt-1 text-sm text-zinc-400">
            {rows.length === 0
              ? "No monitors yet."
              : `${rows.length} monitor${rows.length === 1 ? "" : "s"}.`}
          </p>
        </div>
        <Link
          href="/dashboard/new"
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400"
        >
          New monitor
        </Link>
      </div>

      {rows.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed border-zinc-800 px-6 py-12 text-center">
          <p className="text-zinc-300">Register your first dependency.</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-500">
            Point AgentGuard at a REST JSON endpoint or an MCP server. The first
            check learns a baseline; every check after that is compared against it.
          </p>
        </div>
      ) : (
        <ul className="mt-8 divide-y divide-zinc-900 rounded-lg border border-zinc-900">
          {rows.map((monitor) => (
            <li key={monitor.id}>
              <Link
                href={`/dashboard/monitors/${monitor.id}`}
                className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-zinc-950/60"
              >
                <StatusDot status={monitor.last_status} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-zinc-100">{monitor.name}</span>
                    <span className="shrink-0 rounded border border-zinc-800 px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-500">
                      {monitor.type}
                    </span>
                  </div>
                  <p className="truncate font-mono text-xs text-zinc-500">{monitor.url}</p>
                </div>
                <div className="hidden shrink-0 text-right sm:block">
                  <p className="text-xs text-zinc-400">
                    {monitor.baseline_hash ? "Baseline set" : "No baseline yet"}
                  </p>
                  <p className="text-xs text-zinc-600">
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
