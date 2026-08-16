import type { SchemaChange, Severity } from "@/lib/diff";
import type { MonitorType } from "@/lib/probe";
import type { SchemaMap } from "@/lib/schema";

export type Monitor = {
  id: string;
  name: string;
  type: MonitorType;
  url: string;
  check_interval_seconds: number;
  baseline_schema: SchemaMap | null;
  baseline_hash: string | null;
  baseline_captured_at: string | null;
  last_status: "success" | "error" | null;
  last_checked_at: string | null;
  created_at: string;
};

export type Check = {
  id: string;
  monitor_id: string;
  status: "success" | "error";
  http_status: number | null;
  latency_ms: number | null;
  schema_hash: string | null;
  field_count: number | null;
  error: string | null;
  created_at: string;
};

export type DriftEvent = {
  id: string;
  monitor_id: string;
  check_id: string;
  severity: Severity;
  changes: SchemaChange[];
  detected_at: string;
};

export const CHECK_INTERVALS = [
  { value: 300, label: "Every 5 minutes" },
  { value: 900, label: "Every 15 minutes" },
  { value: 3600, label: "Hourly" },
  { value: 21600, label: "Every 6 hours" },
  { value: 86400, label: "Daily" },
] as const;

export function intervalLabel(seconds: number): string {
  return CHECK_INTERVALS.find((i) => i.value === seconds)?.label ?? `${seconds}s`;
}

export function formatTimestamp(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
