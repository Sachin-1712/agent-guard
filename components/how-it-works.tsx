const STEPS = [
  {
    name: "Save a baseline",
    description:
      "Add a REST endpoint or an MCP server. The first check records its structure: every field and its type, but none of your data.",
  },
  {
    name: "Check it again",
    description:
      "Run a check whenever you want one. This is a prototype, so you start each check yourself.",
  },
  {
    name: "See what changed",
    description:
      "Each difference is listed by its exact path and marked as breaking, a warning or for information.",
  },
] as const;

export function HowItWorks() {
  return (
    <section className="rails relative">
      <div className="wrap py-16 sm:py-24">
        <h2 className="text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">How it works</h2>
        <ol className="mt-10 border-t border-dashed border-muted/50">
          {STEPS.map((step) => (
            <li
              key={step.name}
              className="grid gap-2 border-b border-dashed border-muted/50 py-7 md:grid-cols-2 md:items-baseline md:gap-14"
            >
              <h3 className="text-2xl font-semibold tracking-tight">{step.name}</h3>
              <p className="max-w-xl leading-relaxed text-muted">{step.description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
