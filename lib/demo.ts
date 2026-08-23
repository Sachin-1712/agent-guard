import type { JsonValue } from "@/lib/schema";

export type DemoVariant = "v1" | "v2";

/**
 * Two payloads for the demo endpoint. Switching v1 -> v2 exercises every
 * severity the diff engine can produce:
 *
 *   info      customer.phone            added
 *   warning   customer.middle_name      string -> null   (nullable ambiguity)
 *   warning   refund.tags[]             unknown -> string (empty array learned)
 *   breaking  refund.legacy_id          removed
 *   breaking  refund.amount             number -> string (type changed)
 *
 * Values differ between variants too, so a passing demo also proves the
 * fingerprint ignores values and reacts only to structure.
 */
export const DEMO_PAYLOADS: Record<DemoVariant, JsonValue> = {
  v1: {
    refund: {
      id: "rf_10021",
      // integer cents, the usual payments convention: 4250 == $42.50
      amount: 4250,
      currency: "usd",
      legacy_id: "LEG-4471",
      status: "succeeded",
      tags: [],
    },
    customer: {
      id: "cus_88213",
      email: "ada@example.com",
      middle_name: "Byron",
      verified: true,
    },
    processed_at: "2026-08-01T10:15:00Z",
  },
  v2: {
    refund: {
      id: "rf_77400",
      // number -> string, AND the units move from cents to dollars. An agent
      // still applying the v1 rule ("divide by 100") now reports $0.61 for a
      // $61.00 refund: a silent 100x error, stated confidently.
      amount: "61.00",
      currency: "eur",
      status: "pending",
      tags: ["priority", "manual-review"],
    },
    customer: {
      id: "cus_10555",
      email: "grace@example.com",
      middle_name: null,
      phone: "+1-555-0148",
      verified: false,
    },
    processed_at: "2026-08-16T09:04:00Z",
  },
};

export function otherVariant(variant: DemoVariant): DemoVariant {
  return variant === "v1" ? "v2" : "v1";
}
