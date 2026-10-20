import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  appendFile,
  stat,
} from "node:fs/promises";
import path from "node:path";
import { createClient } from "@/lib/supabase/server";
import { stateHash } from "./harness";
import type { Disposition, FinanceReport } from "./types";

export type FinanceContext =
  | { kind: "local"; directory: string; reviewer: string }
  | {
      kind: "supabase";
      client: Awaited<ReturnType<typeof createClient>>;
      userId: string;
      reviewer: string;
    };
export type StoredEvidence = { report: FinanceReport; reviews: Disposition[] };
const validId = (id: string) =>
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
    id,
  );
export async function financeContext(): Promise<FinanceContext> {
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  ) {
    const client = await createClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user)
      throw new Error(
        "Sign in to use Finance evidence in this configured workspace.",
      );
    return {
      kind: "supabase",
      client,
      userId: user.id,
      reviewer: `Account ${user.id}`,
    };
  }
  if (process.env.NODE_ENV === "production")
    throw new Error(
      "Finance local evidence mode is disabled in production. Configure authentication/storage after review.",
    );
  return {
    kind: "local",
    directory: path.join(process.cwd(), ".agentguard-finance"),
    reviewer: "Local demo reviewer (not authenticated)",
  };
}
export async function saveFinanceReport(
  context: FinanceContext,
  report: FinanceReport,
) {
  if (
    !validId(report.id) ||
    report.integrityHash !== stateHash({ ...report, integrityHash: "" })
  )
    throw new Error("Invalid evidence integrity");
  if (context.kind === "supabase") {
    const { error } = await context.client
      .from("finance_reports")
      .insert({ id: report.id, owner_id: context.userId, report });
    if (error)
      throw new Error(
        "Cannot save Finance evidence. Apply the reviewed additive Finance migration in a test database first.",
      );
  } else {
    await mkdir(context.directory, { recursive: true });
    if (
      (await readdir(context.directory)).filter((name) =>
        name.endsWith(".json"),
      ).length >= 50
    )
      throw new Error(
        "Local evidence limit reached (50 reports). Archive evidence before continuing.",
      );
    await writeFile(
      path.join(context.directory, `${report.id}.json`),
      JSON.stringify(report),
      { flag: "wx", mode: 0o600 },
    );
  }
}
export async function loadFinanceReport(
  context: FinanceContext,
  id: string,
): Promise<StoredEvidence> {
  if (!validId(id)) throw new Error("Invalid evidence id");
  if (context.kind === "supabase") {
    const { data, error } = await context.client
      .from("finance_reports")
      .select("report")
      .eq("id", id)
      .eq("owner_id", context.userId)
      .single();
    if (error || !data) throw new Error("Evidence not found for this account.");
    const { data: reviews, error: reviewError } = await context.client
      .from("finance_reviews")
      .select("timestamp,reviewer,disposition,notes")
      .eq("report_id", id)
      .eq("owner_id", context.userId)
      .order("timestamp");
    if (reviewError) throw new Error("Cannot read review history.");
    const report = data.report as FinanceReport;
    if (
      report.id !== id ||
      report.format !== "agentguard-finance/v1" ||
      report.integrityHash !== stateHash({ ...report, integrityHash: "" })
    )
      throw new Error("Evidence integrity check failed");
    return { report, reviews: (reviews ?? []) as Disposition[] };
  }
  const file = path.join(context.directory, `${id}.json`);
  if ((await stat(file)).size > 3_000_000)
    throw new Error("Evidence file exceeds limit");
  const report = JSON.parse(await readFile(file, "utf8")) as FinanceReport;
  if (
    report.format !== "agentguard-finance/v1" ||
    report.integrityHash !== stateHash({ ...report, integrityHash: "" })
  )
    throw new Error("Evidence integrity check failed");
  let text = "";
  try {
    const reviewsFile = path.join(context.directory, `${id}.reviews.jsonl`);
    if ((await stat(reviewsFile)).size > 500_000)
      throw new Error("Review history exceeds limit");
    text = await readFile(reviewsFile, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return {
    report,
    reviews: text.trim()
      ? text
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line) as Disposition)
      : [],
  };
}
export async function reviewFinanceReport(
  context: FinanceContext,
  id: string,
  disposition: Disposition["disposition"],
  notes: string,
) {
  const existing = await loadFinanceReport(context, id); // Authorization and integrity precede append.
  if (existing.reviews.length >= 100)
    throw new Error("Review history limit reached");
  const review: Disposition = {
    timestamp: new Date().toISOString(),
    reviewer: context.reviewer,
    disposition,
    notes,
  };
  if (context.kind === "supabase") {
    const { error } = await context.client
      .from("finance_reviews")
      .insert({ report_id: id, owner_id: context.userId, ...review });
    if (error) throw new Error("Cannot append review history");
  } else
    await appendFile(
      path.join(context.directory, `${id}.reviews.jsonl`),
      `${JSON.stringify(review)}\n`,
      { mode: 0o600 },
    );
  return { report: existing.report, reviews: [...existing.reviews, review] };
}
export async function recentFinanceReports(
  context: FinanceContext,
): Promise<
  { id: string; startedAt: string; scenario: string; mode: string }[]
> {
  if (context.kind === "supabase") {
    const { data, error } = await context.client
      .from("finance_reports")
      .select("report")
      .eq("owner_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error)
      throw new Error(
        "Finance tables unavailable; see the additive migration.",
      );
    return (data ?? []).map(({ report }: { report: FinanceReport }) => ({
      id: report.id,
      startedAt: report.startedAt,
      scenario: report.scenario,
      mode: report.mode,
    }));
  }
  let names: string[];
  try {
    names = await readdir(context.directory);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const files = await Promise.all(
    names
      .filter((name) => /^[a-f0-9-]+\.json$/i.test(name))
      .map(async (name) => ({
        name,
        mtime: (await stat(path.join(context.directory, name))).mtimeMs,
      })),
  );
  const reports = await Promise.all(
    files
      .sort((a, b) => b.mtime - a.mtime)
      .slice(0, 10)
      .map((file) => loadFinanceReport(context, file.name.slice(0, -5))),
  );
  return reports.map(({ report }) => ({
    id: report.id,
    startedAt: report.startedAt,
    scenario: report.scenario,
    mode: report.mode,
  }));
}
