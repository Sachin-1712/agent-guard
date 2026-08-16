const STEPS = [
  {
    name: "Baseline",
    description:
      "Register a REST endpoint or MCP server URL. AgentGuard samples it and learns a baseline schema fingerprint.",
  },
  {
    name: "Poll",
    description:
      "We re-check your dependency on a schedule — from daily down to every five minutes.",
  },
  {
    name: "Diff",
    description:
      "Every change is diffed against the baseline and classified as breaking, warning, or info.",
  },
  {
    name: "Alert",
    description:
      "You get the exact field path that changed — before your agent starts answering wrong.",
  },
] as const;

export function HowItWorks() {
  return (
    <section className="border-y border-zinc-900 bg-zinc-950/60">
      <div className="mx-auto w-full max-w-5xl px-6 py-20">
        <h2 className="text-center text-3xl font-bold tracking-tight text-zinc-50">
          How it works
        </h2>
        <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => (
            <div key={step.name} className="relative">
              <div className="mb-3 flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/10 font-mono text-xs text-emerald-400">
                  {index + 1}
                </span>
                <h3 className="font-semibold text-zinc-100">{step.name}</h3>
              </div>
              <p className="text-sm leading-relaxed text-zinc-400">
                {step.description}
              </p>
            </div>
          ))}
        </div>
        <pre className="mx-auto mt-12 w-fit max-w-full overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900/70 px-5 py-4 font-mono text-xs leading-relaxed text-zinc-300">
          <code>{`severity: breaking
path:     tools.refund.inputSchema.amount.type
change:   number → integer`}</code>
        </pre>
      </div>
    </section>
  );
}
