export const TIERS = ["free", "pro", "team"] as const;

export type Tier = (typeof TIERS)[number];

export type WaitlistState =
  | { status: "idle" }
  | { status: "success"; message: string }
  | { status: "error"; message: string };
