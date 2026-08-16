"use client";

import { useActionState } from "react";
import { joinWaitlist } from "@/app/actions";
import type { Tier, WaitlistState } from "@/lib/waitlist";

const initialState: WaitlistState = { status: "idle" };

export function WaitlistForm({ tier }: { tier?: Tier }) {
  const [state, formAction, pending] = useActionState(joinWaitlist, initialState);

  if (state.status === "success") {
    return (
      <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
        {state.message}
      </p>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {tier ? <input type="hidden" name="tier" value={tier} /> : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor={tier ? `email-${tier}` : "email-hero"} className="sr-only">
          Email address
        </label>
        <input
          id={tier ? `email-${tier}` : "email-hero"}
          type="email"
          name="email"
          required
          placeholder="you@company.com"
          className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending}
          className="shrink-0 rounded-md bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-60"
        >
          {pending ? "Joining…" : "Join the waitlist"}
        </button>
      </div>
      {state.status === "error" ? (
        <p role="alert" className="text-sm text-red-400">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
