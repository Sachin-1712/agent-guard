"use client";

import { useEffect, useRef } from "react";
import type { Tier } from "@/lib/waitlist";
import { WaitlistForm } from "@/components/waitlist-form";

const TIER_NAMES: Record<Tier, string> = {
  free: "Free",
  pro: "Pro",
  team: "Team",
};

export function WaitlistModal({
  tier,
  onClose,
}: {
  tier: Tier;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => {
        // The dialog element itself is only the click target when the
        // backdrop area is clicked; clicks inside land on the inner div.
        if (event.target === dialogRef.current) {
          dialogRef.current?.close();
        }
      }}
      className="m-auto w-full max-w-md bg-transparent p-4 backdrop:bg-black/70"
    >
      <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-6 shadow-xl">
        <div className="mb-2 flex items-start justify-between gap-4">
          <h3 className="text-lg font-semibold text-zinc-100">
            Join the {TIER_NAMES[tier]} waitlist
          </h3>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="rounded p-1 text-zinc-500 transition-colors hover:text-zinc-200"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <p className="mb-5 text-sm text-zinc-400">
          AgentGuard is in private beta. Leave your email and we&apos;ll let you
          know as soon as the {TIER_NAMES[tier]} plan is available.
        </p>
        <WaitlistForm tier={tier} />
      </div>
    </dialog>
  );
}
