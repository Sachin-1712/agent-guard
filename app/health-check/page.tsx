import type { Metadata } from "next";
import Link from "next/link";
import { HealthCheckForm } from "@/components/health-check-form";

export const metadata: Metadata = {
  title: "API health check — AgentGuard",
  description:
    "Paste a REST JSON URL to see reachability, latency, status code, schema fingerprint and detected fields. No signup.",
};

export default function HealthCheckPage() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 py-5">
        <Link href="/" className="font-mono text-sm font-semibold tracking-tight text-zinc-100">
          agent<span className="text-emerald-400">guard</span>
        </Link>
        <Link href="/signup" className="text-sm text-zinc-400 transition-colors hover:text-zinc-100">
          Sign up
        </Link>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-50">API health check</h1>
        <p className="mt-3 max-w-2xl text-zinc-400">
          Paste any public REST JSON endpoint. You&apos;ll get reachability, latency,
          status code, a structural schema fingerprint, and every field we detect —
          no signup. Monitoring that fingerprint over time is what AgentGuard does.
        </p>
        <HealthCheckForm />
      </main>
    </>
  );
}
