import Link from "next/link";
import { Hero } from "@/components/hero";
import { HowItWorks } from "@/components/how-it-works";
import { Pricing } from "@/components/pricing";

export default function Home() {
  return (
    <>
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <span className="font-mono text-sm font-semibold tracking-tight text-zinc-100">
          agent<span className="text-emerald-400">guard</span>
        </span>
        <nav className="flex items-center gap-5">
          <Link href="/finance" className="text-sm text-sky-300 hover:text-sky-100">Finance</Link>
          <Link href="/compatibility" className="text-sm text-emerald-400 transition-colors hover:text-emerald-200">Compatibility Lab</Link>
          <Link
            href="/health-check"
            className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
          >
            Health check
          </Link>
          <a
            href="#pricing"
            className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
          >
            Pricing
          </a>
          <Link
            href="/login"
            className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
          >
            Sign in
          </Link>
        </nav>
      </header>
      <main className="flex-1">
        <Hero />
        <HowItWorks />
        <Pricing />
      </main>
      <footer className="border-t border-zinc-900">
        <p className="mx-auto w-full max-w-5xl px-6 py-8 text-sm text-zinc-600">
          © 2026 AgentGuard
        </p>
      </footer>
    </>
  );
}
