import type { Metadata } from "next";
import Link from "next/link";
import { MonitorForm } from "@/components/dashboard/monitor-form";

export const metadata: Metadata = { title: "New monitor — AgentGuard" };

export default function NewMonitorPage() {
  return (
    <div className="mx-auto w-full max-w-xl px-6 py-10">
      <Link href="/dashboard" className="text-sm text-zinc-500 hover:text-zinc-300">
        ← Monitors
      </Link>
      <h1 className="mt-4 text-2xl font-bold tracking-tight text-zinc-50">New monitor</h1>
      <p className="mt-1 text-sm text-zinc-400">
        The first check stores a baseline schema. Later checks are diffed against it.
      </p>
      <MonitorForm />
    </div>
  );
}
