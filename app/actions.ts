"use server";

import { supabaseAdmin } from "@/lib/supabase";
import { TIERS, type Tier, type WaitlistState } from "@/lib/waitlist";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function joinWaitlist(
  _prev: WaitlistState,
  formData: FormData
): Promise<WaitlistState> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const rawTier = formData.get("tier");
  const tier = TIERS.find((t) => t === rawTier) ?? null;

  if (!EMAIL_PATTERN.test(email) || email.length > 254) {
    return { status: "error", message: "Enter a valid email address." };
  }

  const supabase = supabaseAdmin();
  if (!supabase) {
    console.error(
      "joinWaitlist: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are not set"
    );
    return {
      status: "error",
      message: "Something went wrong. Please try again later.",
    };
  }

  // tier_clicked is only included when a pricing button was clicked, so a
  // duplicate email updates the tier (latest click wins) while a hero-form
  // resubmit leaves an existing tier untouched. created_at keeps its
  // original default either way.
  const row: { email: string; tier_clicked?: Tier } = { email };
  if (tier) {
    row.tier_clicked = tier;
  }

  const { error } = await supabase
    .from("waitlist")
    .upsert(row, { onConflict: "email" });

  if (error) {
    console.error("joinWaitlist: upsert failed", error);
    return {
      status: "error",
      message: "Something went wrong. Please try again later.",
    };
  }

  return { status: "success", message: "You're on the list. We'll be in touch." };
}
