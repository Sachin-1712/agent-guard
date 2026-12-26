import { toggleDemoVariant, type DemoEndpoint } from "@/app/dashboard/demo-actions";

/**
 * Lets you produce a real drift event on demand: monitor this URL, run a
 * check to store the baseline, toggle the shape, run another check.
 */
export function DemoCard({ endpoint }: { endpoint: DemoEndpoint }) {
  return (
    <section className="mt-10 panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-ink">Demo endpoint</h2>
          <p className="mt-1 max-w-xl text-sm text-muted">
            A JSON endpoint whose shape you control, for testing drift detection.
            Create a monitor against it, run a check to store the baseline, then
            toggle the shape and run another check.
          </p>
        </div>
        <form action={toggleDemoVariant}>
          <button
            type="submit"
            className="btn-quiet"
          >
            Toggle schema
          </button>
        </form>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-1 overflow-x-auto border border-line bg-paper px-3 py-2 font-mono text-xs text-ink">
          {endpoint.url}
        </code>
        <span className="shrink-0 border border-ok/40 bg-ok-soft px-2 py-1 font-mono text-xs text-ok">
          serving {endpoint.variant}
        </span>
      </div>

      <p className="mt-3 text-xs text-muted">
        Toggling v1 → v2 produces one <span className="text-info">info</span>,
        two <span className="text-warning">warning</span> and two{" "}
        <span className="text-breaking">breaking</span> changes — including an
        amount that silently turns from a number into a string.
      </p>
    </section>
  );
}
