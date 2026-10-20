"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { validateUrl } from "@/lib/ssrf";
import { runProbe, type MonitorType } from "@/lib/probe";
import { diffSchemas, worstSeverity } from "@/lib/diff";
import type { SchemaMap } from "@/lib/schema";
import { CHECK_INTERVALS } from "@/lib/monitors";
import { compareMcpSnapshots } from "@/lib/mcp-contract";

export type ActionState = { status: "idle" } | { status: "error"; message: string };

const MONITOR_TYPES: MonitorType[] = ["rest", "mcp"];

export async function createMonitor(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name = String(formData.get("name") ?? "").trim();
  const url = String(formData.get("url") ?? "").trim();
  const rawType = String(formData.get("type") ?? "");
  const rawInterval = Number(formData.get("check_interval_seconds"));

  if (!name) return { status: "error", message: "Give the monitor a name." };
  const type = MONITOR_TYPES.find((t) => t === rawType);
  if (!type) return { status: "error", message: "Choose a monitor type." };
  const interval = CHECK_INTERVALS.find((i) => i.value === rawInterval);
  if (!interval) return { status: "error", message: "Choose a check interval." };

  // Cheap shape check before the insert; the real network-level guard runs
  // inside the probe when the first check fetches the URL.
  const validated = validateUrl(url);
  if (!validated.ok) return { status: "error", message: validated.reason };

  const { data, error } = await supabase
    .from("monitors")
    .insert({
      user_id: user.id,
      name,
      type,
      url: validated.url.toString(),
      check_interval_seconds: interval.value,
    })
    .select("id")
    .single();

  if (error) {
    console.error("createMonitor: insert failed", error);
    return { status: "error", message: "Could not create the monitor. Please try again." };
  }

  redirect(`/dashboard/monitors/${data.id}`);
}

export async function deleteMonitor(formData: FormData) {
  const supabase = await createClient();
  const id = String(formData.get("id") ?? "");
  // RLS restricts the delete to the caller's own rows.
  await supabase.from("monitors").delete().eq("id", id);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

/**
 * Runs one check. The first successful check stores the baseline; every later
 * one diffs against it and records a drift event when the structure moved.
 */
export async function runCheck(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const monitorId = String(formData.get("id") ?? "");
  const { data: monitor } = await supabase
    .from("monitors")
    .select("id, type, url, baseline_schema, baseline_hash")
    .eq("id", monitorId)
    .single();

  if (!monitor) redirect("/dashboard");

  const probe = await runProbe(monitor.type as MonitorType, monitor.url);

  const { data: check } = await supabase
    .from("checks")
    .insert({
      monitor_id: monitor.id,
      status: probe.ok ? "success" : "error",
      http_status: probe.httpStatus,
      latency_ms: probe.latencyMs,
      schema_hash: probe.ok ? probe.hash : null,
      schema: probe.ok ? probe.schema : null,
      field_count: probe.ok ? probe.fieldCount : null,
      error: probe.ok ? null : probe.error,
    })
    .select("id")
    .single();

  const monitorUpdate: Record<string, unknown> = {
    last_status: probe.ok ? "success" : "error",
    last_checked_at: new Date().toISOString(),
  };

  if (probe.ok) {
    const baseline = monitor.baseline_schema as SchemaMap | null;

    if (!baseline) {
      // First successful check: learn the baseline, nothing to diff against.
      monitorUpdate.baseline_schema = probe.schema;
      monitorUpdate.baseline_hash = probe.hash;
      monitorUpdate.baseline_captured_at = new Date().toISOString();
    } else if (probe.hash !== monitor.baseline_hash && check) {
      const changes = monitor.type === "mcp"
        ? compareMcpSnapshots(baseline, probe.schema).changes
        : diffSchemas(baseline, probe.schema);
      if (changes.length > 0) {
        await supabase.from("drift_events").insert({
          monitor_id: monitor.id,
          check_id: check.id,
          severity: worstSeverity(changes),
          changes,
        });
      }
    }
  }

  await supabase.from("monitors").update(monitorUpdate).eq("id", monitor.id);

  revalidatePath(`/dashboard/monitors/${monitor.id}`);
  revalidatePath("/dashboard");
}

/**
 * Re-learns the baseline from the current live schema, clearing the drift the
 * user has already reviewed.
 */
export async function acceptBaseline(formData: FormData): Promise<void> {
  const supabase = await createClient();
  const monitorId = String(formData.get("id") ?? "");

  const { data: monitor } = await supabase
    .from("monitors")
    .select("id, type, url")
    .eq("id", monitorId)
    .single();
  if (!monitor) redirect("/dashboard");

  const probe = await runProbe(monitor.type as MonitorType, monitor.url);
  if (probe.ok) {
    await supabase
      .from("monitors")
      .update({
        baseline_schema: probe.schema,
        baseline_hash: probe.hash,
        baseline_captured_at: new Date().toISOString(),
      })
      .eq("id", monitor.id);
  }

  revalidatePath(`/dashboard/monitors/${monitor.id}`);
}
