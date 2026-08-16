import { WaitlistForm } from "@/components/waitlist-form";

export function Hero() {
  return (
    <section className="mx-auto w-full max-w-3xl px-6 pt-24 pb-20 text-center sm:pt-32">
      <p className="mb-6 inline-block rounded-full border border-zinc-800 bg-zinc-900/60 px-3 py-1 text-xs font-medium tracking-wide text-zinc-400">
        Schema-drift monitoring for AI agents
      </p>
      <h1 className="text-4xl font-bold tracking-tight text-zinc-50 sm:text-5xl">
        Your agent won&apos;t tell you when its tools change.{" "}
        <span className="text-emerald-400">We will.</span>
      </h1>
      <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-zinc-400">
        Agents discover their tools at runtime — MCP servers and REST APIs with
        no compile-time contract. When a schema drifts on the other side, your
        agent doesn&apos;t crash. It quietly adapts and returns confidently
        wrong answers. AgentGuard watches every dependency and alerts a human
        the moment a schema shifts.
      </p>
      <div className="mx-auto mt-10 max-w-md text-left">
        <WaitlistForm />
      </div>
    </section>
  );
}
