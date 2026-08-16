"use client";

import { useActionState, useState } from "react";
import { createMonitor, type ActionState } from "@/app/dashboard/actions";
import { CHECK_INTERVALS } from "@/lib/monitors";

const initialState: ActionState = { status: "idle" };

const FIELD =
  "w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none";

export function MonitorForm() {
  const [state, formAction, pending] = useActionState(createMonitor, initialState);
  const [type, setType] = useState<"rest" | "mcp">("rest");

  return (
    <form action={formAction} className="mt-8 flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <label htmlFor="name" className="text-sm font-medium text-zinc-300">
          Name
        </label>
        <input id="name" name="name" required maxLength={100} className={FIELD} placeholder="Payments API" />
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium text-zinc-300">Type</legend>
        <div className="grid grid-cols-2 gap-3">
          {(["rest", "mcp"] as const).map((value) => (
            <label
              key={value}
              className={`cursor-pointer rounded-md border px-3 py-2.5 text-sm transition-colors ${
                type === value
                  ? "border-emerald-500/60 bg-emerald-500/10 text-zinc-100"
                  : "border-zinc-700 text-zinc-400 hover:border-zinc-600"
              }`}
            >
              <input
                type="radio"
                name="type"
                value={value}
                checked={type === value}
                onChange={() => setType(value)}
                className="sr-only"
              />
              <span className="font-medium uppercase">{value}</span>
              <span className="mt-0.5 block text-xs text-zinc-500">
                {value === "rest" ? "JSON endpoint" : "Tool schemas · experimental"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="url" className="text-sm font-medium text-zinc-300">
          URL
        </label>
        <input
          id="url"
          name="url"
          type="url"
          required
          className={FIELD}
          placeholder={type === "rest" ? "https://api.example.com/v1/refunds" : "https://mcp.example.com/mcp"}
        />
        <p className="text-xs text-zinc-500">
          Must be a public http(s) URL. Private, loopback and cloud-metadata
          addresses are rejected.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="check_interval_seconds" className="text-sm font-medium text-zinc-300">
          Check interval
        </label>
        <select id="check_interval_seconds" name="check_interval_seconds" defaultValue={3600} className={FIELD}>
          {CHECK_INTERVALS.map((interval) => (
            <option key={interval.value} value={interval.value}>
              {interval.label}
            </option>
          ))}
        </select>
        <p className="text-xs text-zinc-500">
          Stored for later — this prototype runs checks manually from the monitor page.
        </p>
      </div>

      {state.status === "error" ? (
        <p role="alert" className="text-sm text-red-400">
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
      >
        {pending ? "Creating…" : "Create monitor"}
      </button>
    </form>
  );
}
