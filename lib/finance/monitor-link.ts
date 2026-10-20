import type { FinanceContext } from "./storage";
import type { FinanceReport } from "./types";

/** Reuses the original account/session boundary. No endpoint is re-probed and
 * no paid model call is triggered by this link. The report records real drift. */
export async function financeMonitorTrigger(
  context: FinanceContext,
  monitorId?: string,
): Promise<FinanceReport["trigger"]> {
  if (!monitorId) return { kind: "manual" };
  if (context.kind !== "supabase" || !/^[a-f0-9-]{36}$/i.test(monitorId))
    throw new Error("A linked monitor requires an authenticated workspace.");
  const { data: monitor, error } = await context.client
    .from("monitors")
    .select("id")
    .eq("id", monitorId)
    .eq("user_id", context.userId)
    .single();
  if (error || !monitor) throw new Error("Monitor not found for this account.");
  const { data: event, error: driftError } = await context.client
    .from("drift_events")
    .select("check_id,changes")
    .eq("monitor_id", monitor.id)
    .order("detected_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (
    driftError ||
    !event ||
    !Array.isArray(event.changes) ||
    !event.changes.length
  )
    throw new Error(
      "This monitor has no recorded structural drift to trigger a regression.",
    );
  return {
    kind: "structural",
    monitorId: monitor.id,
    checkId: event.check_id,
    changes: event.changes,
  };
}
