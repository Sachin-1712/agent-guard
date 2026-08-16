"use client";

import Link from "next/link";
import { useActionState } from "react";
import { runHealthCheck, type HealthCheckState } from "@/app/health-check/actions";

const initialState: HealthCheckState = { status: "idle" };

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-zinc-900 bg-zinc-950/40 px-4 py-3">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 truncate font-mono text-sm text-zinc-200">{value}</p>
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
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2.5 font-mono text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-md bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
        >
          {pending ? "Checking…" : "Run check"}
        </button>
      </form>

      {state.status === "error" ? (
        <p role="alert" className="mt-4 rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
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

          <div className="mt-3 rounded-lg border border-zinc-900 bg-zinc-950/40 px-4 py-3">
            <p className="text-xs text-zinc-500">Schema fingerprint (sha256, structure only)</p>
            <p className="mt-1 overflow-x-auto font-mono text-xs text-emerald-300">{state.hash}</p>
          </div>

          <h2 className="mt-8 text-lg font-semibold text-zinc-100">Detected fields</h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-zinc-900">
            <table className="w-full min-w-[24rem] text-left text-sm">
              <tbody className="divide-y divide-zinc-900">
                {state.fields.map((field) => (
                  <tr key={field.path}>
                    <td className="px-4 py-2 font-mono text-xs text-zinc-200">{field.path}</td>
                    <td className="px-4 py-2 text-right font-mono text-xs text-zinc-500">
                      {field.type}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {state.fieldCount > state.fields.length ? (
            <p className="mt-2 text-xs text-zinc-500">
              Showing the first {state.fields.length} of {state.fieldCount} fields.
            </p>
          ) : null}

          <p className="mt-8 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            This fingerprint is a snapshot.{" "}
            <Link href="/signup" className="font-semibold underline underline-offset-2">
              Create an account
            </Link>{" "}
            to watch it and get told when it changes.
          </p>
        </section>
      ) : null}
    </>
  );
}
