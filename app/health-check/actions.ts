"use server";

import { probeRest } from "@/lib/probe";

export type HealthCheckState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "success";
      url: string;
      httpStatus: number | null;
      latencyMs: number;
      hash: string;
      fieldCount: number;
      fields: { path: string; type: string }[];
    };

const MAX_FIELDS_SHOWN = 60;

/** Public, unauthenticated, and writes nothing — just runs a probe. */
export async function runHealthCheck(
  _prev: HealthCheckState,
  formData: FormData
): Promise<HealthCheckState> {
  const url = String(formData.get("url") ?? "").trim();
  if (!url) return { status: "error", message: "Enter a URL." };

  const probe = await probeRest(url);
  if (!probe.ok) {
    return { status: "error", message: probe.error };
  }

  return {
    status: "success",
    url,
    httpStatus: probe.httpStatus,
    latencyMs: probe.latencyMs,
    hash: probe.hash,
    fieldCount: probe.fieldCount,
    fields: Object.entries(probe.schema)
      .slice(0, MAX_FIELDS_SHOWN)
      .map(([path, type]) => ({ path, type })),
  };
}
