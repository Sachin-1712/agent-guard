"use client";

import Link from "next/link";
import { useActionState } from "react";
import { runHealthCheck, type HealthCheckState } from "@/app/health-check/actions";
import { LINKS } from "@/lib/links";

const initialState: HealthCheckState = { status: "idle" };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 truncate font-mono text-sm text-ink">{value}</p>
    </div>
  );
}

export function HealthCheckForm() {
  const [state, formAction, pending] = useActionState(runHealthCheck, initialState);

  return (
    <>
      <form action={formAction} className="mt-8 flex flex-col gap-3 sm:flex-row">
        <label htmlFor="url" className="sr-only">
          REST JSON URL
        </label>
        <input
          id="url"
          name="url"
          type="url"
          required
          placeholder="https://api.example.com/v1/resource"
          className="field font-mono"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 btn btn-navy"
        >
          {pending ? "Checking…" : "Run check"}
        </button>
      </form>

      {state.status === "error" ? (
        <p role="alert" className="mt-4 border border-breaking/40 bg-breaking-soft px-4 py-3 text-sm text-breaking">
          {state.message}
        </p>
      ) : null}

      {state.status === "success" ? (
        <section className="mt-8">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Reachable" value="yes" />
            <Stat label="Status code" value={String(state.httpStatus ?? "—")} />
            <Stat label="Latency" value={`${state.latencyMs}ms`} />
            <Stat label="Fields detected" value={String(state.fieldCount)} />
          </div>

          <div className="mt-3 panel px-4 py-3">
            <p className="text-xs text-muted">Schema fingerprint (sha256, structure only)</p>
            <p className="mt-1 overflow-x-auto font-mono text-xs text-ok">{state.hash}</p>
          </div>

          <h2 className="mt-8 text-lg font-semibold text-ink">Detected fields</h2>
          <div className="mt-3 panel overflow-x-auto">
            <table className="w-full min-w-[24rem] text-left text-sm">
              <tbody className="divide-y divide-line">
                {state.fields.map((field) => (
                  <tr key={field.path}>
                    <td className="px-4 py-2 font-mono text-xs text-ink">{field.path}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-muted">
                      {field.type}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {state.fieldCount > state.fields.length ? (
            <p className="mt-2 text-xs text-muted">
              Showing the first {state.fields.length} of {state.fieldCount} fields.
            </p>
          ) : null}

          <p className="mt-8 border border-ok/40 bg-ok-soft px-4 py-3 text-sm text-ok">
            This is one snapshot. If a field is renamed or changes type, the
            fingerprint changes too.{" "}
            <Link href={LINKS.blog} className="font-semibold underline underline-offset-2">
              Read why that matters
            </Link>
          </p>
        </section>
      ) : null}
    </>
  );
}
