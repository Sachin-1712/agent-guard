import type { Metadata } from "next";
import { FinanceWorkspace } from "@/components/finance/workspace";
import { runFinance } from "@/lib/finance/harness";
import { financeLiveConfiguration } from "@/lib/finance/nebius";
import { financeContext, recentFinanceReports } from "@/lib/finance/storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "AgentGuard Finance — Refund regression evidence",
  description:
    "Test refund amount, balance, approval and duplicate-action behavior with synthetic fixtures. Not compliance certification.",
};
export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ monitor?: string }>;
}) {
  const { monitor } = await searchParams;
  let history: Awaited<ReturnType<typeof recentFinanceReports>> = [],
    storage = "Local synthetic evidence",
    storageError = "";
  try {
    const context = await financeContext();
    storage =
      context.kind === "supabase"
        ? "Account-scoped Supabase / RLS"
        : "Local synthetic evidence (not authenticated)";
    history = await recentFinanceReports(context);
  } catch (error) {
    storageError =
      error instanceof Error ? error.message : "Evidence storage unavailable.";
  }
  return (
    <FinanceWorkspace
      initial={await runFinance("units", { guided: true })}
      history={history}
      live={financeLiveConfiguration()}
      storage={storage}
      storageError={storageError}
      monitorId={monitor}
    />
  );
}
