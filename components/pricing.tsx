"use client";

import { useState } from "react";
import type { Tier } from "@/lib/waitlist";
import { WaitlistModal } from "@/components/waitlist-modal";

const PLANS: {
  tier: Tier;
  name: string;
  price: string;
  cadence: string;
  features: string[];
  highlighted: boolean;
}[] = [
  {
    tier: "free",
    name: "Free",
    price: "$0",
    cadence: "forever",
    features: ["5 monitors", "Daily checks", "7-day history"],
    highlighted: false,
  },
  {
    tier: "pro",
    name: "Pro",
    price: "$29",
    cadence: "per month",
    features: ["25 monitors", "15-minute checks", "90-day history", "Slack alerts"],
    highlighted: true,
  },
  {
    tier: "team",
    name: "Team",
    price: "$99",
    cadence: "per month",
    features: ["100 monitors", "5-minute checks", "1-year history", "PagerDuty alerts"],
    highlighted: false,
  },
];

export function Pricing() {
  const [selectedTier, setSelectedTier] = useState<Tier | null>(null);

  return (
    <section id="pricing" className="mx-auto w-full max-w-5xl px-6 py-20">
      <h2 className="text-center text-3xl font-bold tracking-tight text-zinc-50">
        Pricing
      </h2>
      <p className="mt-3 text-center text-zinc-400">
        Simple plans, no usage metering. Join the waitlist for early access.
      </p>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {PLANS.map((plan) => (
          <div
            key={plan.tier}
            className={`flex flex-col rounded-lg border p-6 ${
              plan.highlighted
                ? "border-emerald-500/50 bg-emerald-500/[0.04]"
                : "border-zinc-800 bg-zinc-950/40"
            }`}
          >
            <h3 className="font-semibold text-zinc-100">{plan.name}</h3>
            <p className="mt-3">
              <span className="text-3xl font-bold text-zinc-50">{plan.price}</span>{" "}
              <span className="text-sm text-zinc-500">{plan.cadence}</span>
            </p>
            <ul className="mt-5 mb-8 space-y-2.5">
              {plan.features.map((feature) => (
                <li key={feature} className="flex items-center gap-2.5 text-sm text-zinc-300">
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="shrink-0 text-emerald-400">
                    <path d="M2.5 7.5L5.5 10.5L11.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  {feature}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setSelectedTier(plan.tier)}
              className={`mt-auto rounded-md px-4 py-2.5 text-sm font-semibold transition-colors ${
                plan.highlighted
                  ? "bg-emerald-500 text-zinc-950 hover:bg-emerald-400"
                  : "border border-zinc-700 text-zinc-200 hover:border-zinc-500 hover:text-zinc-50"
              }`}
            >
              Get {plan.name}
            </button>
          </div>
        ))}
      </div>
      {selectedTier ? (
        <WaitlistModal tier={selectedTier} onClose={() => setSelectedTier(null)} />
      ) : null}
    </section>
  );
}
