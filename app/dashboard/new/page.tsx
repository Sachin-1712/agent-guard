import type { Metadata } from "next";
import Link from "next/link";
import { MonitorForm } from "@/components/dashboard/monitor-form";

export const metadata: Metadata = { title: "New monitor — AgentGuard" };

export default function NewMonitorPage() {
  return (
    <div className="mx-auto w-full max-w-xl px-5 py-10">
      <Link href="/dashboard" className="text-sm text-muted hover:text-ink">
        ← Monitors
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight text-ink">New monitor</h1>
      <p className="mt-1 text-sm text-muted">
        The first check stores a baseline schema. Later checks are diffed against it.
      </p>
      <MonitorForm />
    </div>
  );
}
