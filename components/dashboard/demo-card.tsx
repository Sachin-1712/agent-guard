import { toggleDemoVariant, type DemoEndpoint } from "@/app/dashboard/demo-actions";

/**
 * Lets you produce a real drift event on demand: monitor this URL, run a
 * check to store the baseline, toggle the shape, run another check.
 */
export function DemoCard({ endpoint }: { endpoint: DemoEndpoint }) {
  return (
    <section className="mt-10 rounded-lg border border-zinc-900 bg-zinc-950/40 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-semibold text-zinc-100">Demo endpoint</h2>
          <p className="mt-1 max-w-xl text-sm text-zinc-400">
            A JSON endpoint whose shape you control, for testing drift detection.
            Create a monitor against it, run a check to store the baseline, then
            toggle the shape and run another check.
          </p>
        </div>
        <form action={toggleDemoVariant}>
          <button
            type="submit"
            className="rounded-md border border-zinc-700 px-3 py-2 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-500 hover:text-zinc-50"
          >
            Toggle schema
          </button>
        </form>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <code className="min-w-0 flex-1 overflow-x-auto rounded border border-zinc-800 bg-zinc-900/70 px-3 py-2 font-mono text-xs text-zinc-300">
          {endpoint.url}
        </code>
        <span className="shrink-0 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1 font-mono text-xs text-emerald-300">
          serving {endpoint.variant}
        </span>
      </div>

      <p className="mt-3 text-xs text-zinc-500">
        Toggling v1 → v2 produces one <span className="text-sky-300">info</span>,
        two <span className="text-amber-300">warning</span> and two{" "}
        <span className="text-red-300">breaking</span> changes — including an
        amount that silently turns from a number into a string.
      </p>
    </section>
  );
}
