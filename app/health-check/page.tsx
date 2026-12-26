import type { Metadata } from "next";
import { HealthCheckForm } from "@/components/health-check-form";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "API health check — AgentGuard",
  description:
    "Paste a REST JSON URL to see reachability, latency, status code, schema fingerprint and detected fields. No signup.",
};

export default function HealthCheckPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-14 sm:px-8 sm:py-20">
        <h1 className="text-4xl leading-tight font-semibold tracking-tight">Check an API</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">
          Paste the address of any public JSON endpoint. You&apos;ll see whether it
          answers, how fast, and every field it returns. No account needed.
        </p>
        <HealthCheckForm />
      </main>
      <SiteFooter />
    </>
  );
}
