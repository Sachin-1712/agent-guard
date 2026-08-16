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
        <a
          href="#pricing"
          className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
        >
          Pricing
        </a>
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
