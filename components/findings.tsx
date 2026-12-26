import { LINKS } from "@/lib/links";

// From research/mcp-census/analysis/results/results.json.
const FINDINGS = [
  { count: 24, of: 137, text: "never returned a list of tools, though the registry lists them as active" },
  { count: 29, of: 112, text: "changed their tools, or a tool's inputs, during the study" },
  { count: 3, of: 112, text: "made a change that would refuse a call an agent might plausibly make" },
] as const;

export function Findings() {
  return (
    <section className="rails relative">
      <div className="wrap py-16 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className="max-w-2xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            We checked 200 public MCP servers to see how often this happens
          </h2>
          <a href={LINKS.report} className="btn btn-navy">
            Read the full report
          </a>
        </div>
        <dl className="mt-12 grid border-t border-line md:grid-cols-3">
          {FINDINGS.map(({ count, of, text }) => (
            <div
              key={text}
              className="flex flex-col border-b border-line py-7 md:px-8 md:not-first:border-l md:first:pl-0 md:last:pr-0"
            >
              <dt className="order-2 mt-4 leading-relaxed text-muted">{text}</dt>
              <dd className="order-1">
                <span className="text-5xl font-semibold tracking-tight">{count}</span>{" "}
                <span className="text-lg text-muted">of {of} servers</span>
                <span aria-hidden="true" className="mt-4 block h-2 bg-line">
                  <span className="block h-full bg-ink" style={{ width: `${(count / of) * 100}%` }} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted">
          Random sample from the official MCP Registry, 13 runs from 15 to 26
          December 2026. Servers that needed a login were not followed. Totals
          differ because some servers blocked every check, and only servers that
          worked at least twice could be compared.
        </p>
      </div>
    </section>
  );
}
