import Link from "next/link";
import { HeroDiagram } from "@/components/hero-diagram";
import { LINKS } from "@/lib/links";

export function Hero() {
  return (
    <section className="on-navy rails relative bg-navy text-white">
      <div className="wrap pt-14 pb-14 sm:pt-20 sm:pb-20">
        <h1 className="max-w-4xl text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
          Your agent won&apos;t tell you when its tools change. We will.
        </h1>
        <div className="mt-7 grid gap-8 lg:grid-cols-2 lg:gap-14">
          <p className="max-w-xl text-lg leading-relaxed text-navy-muted">
            AI agents rely on APIs and MCP servers that other people control.
            When one changes shape, the agent often carries on and gets things
            wrong. AgentGuard compares each tool with a saved baseline and shows
            you the exact field that changed.
          </p>
          <div className="flex flex-wrap content-start gap-x-6 gap-y-3 lg:pt-1">
            <Link href={LINKS.blog} className="btn btn-citron">
              Read the blog post
            </Link>
            <Link
              href="/health-check"
              className="inline-flex min-h-11 items-center font-semibold underline decoration-navy-muted underline-offset-4 hover:decoration-citron"
            >
              Check an API
            </Link>
          </div>
        </div>
        <div className="mt-12 sm:mt-16">
          <HeroDiagram />
          <MobileAlert />
        </div>
      </div>
    </section>
  );
}

/** The diagram's result card alone: the full wiring is unreadable on a phone. */
function MobileAlert() {
  return (
    <div className="border border-coral bg-navy-raised md:hidden">
      <p className="flex justify-between bg-coral px-4 py-2.5 text-navy">
        <span className="font-semibold">Breaking change</span>
        <span>Payments API</span>
      </p>
      <div className="px-4 py-4">
        <p className="font-mono">refund.amount</p>
        <p className="mt-2 font-mono text-navy-muted">− number</p>
        <p className="font-mono text-coral">+ string</p>
        <p className="mt-3 text-sm text-navy-muted">The API said 61.00. The agent said $0.61.</p>
      </div>
    </div>
  );
}
