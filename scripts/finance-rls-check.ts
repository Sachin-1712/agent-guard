import { createClient } from "@supabase/supabase-js";
import { pathToFileURL } from "node:url";
import { runFinance } from "../lib/finance/harness";

export function rlsConfiguration(
  env: Record<string, string | undefined>,
  execute: boolean,
) {
  if (!execute || env.FINANCE_RLS_TEST_APPROVED !== "true")
    throw new Error(
      "BLOCKED: --execute and FINANCE_RLS_TEST_APPROVED=true require prior approval of an isolated test project.",
    );
  const url = new URL(env.NEXT_PUBLIC_SUPABASE_URL || "");
  if (
    url.href !== env.FINANCE_RLS_APPROVED_URL ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    !(
      (url.protocol === "https:" &&
        url.hostname.endsWith(".supabase.co") &&
        !url.port) ||
      (url.protocol === "http:" &&
        url.hostname === "127.0.0.1" &&
        url.port === "54321")
    )
  )
    throw new Error(
      "BLOCKED: test URL must exactly match the explicitly approved Supabase project URL (including trailing slash).",
    );
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  let publicKey = key.startsWith("sb_publishable_");
  try {
    publicKey ||=
      JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString())
        .role === "anon";
  } catch {
    /* Not a legacy anon JWT. */
  }
  if (!publicKey || key.startsWith("sb_secret_"))
    throw new Error(
      "BLOCKED: only a public/anon test-project key is permitted, never service-role.",
    );
  const a = {
    email: env.FINANCE_RLS_A_EMAIL || "",
    password: env.FINANCE_RLS_A_PASSWORD || "",
  };
  const b = {
    email: env.FINANCE_RLS_B_EMAIL || "",
    password: env.FINANCE_RLS_B_PASSWORD || "",
  };
  if (!a.email || !a.password || !b.email || !b.password || a.email === b.email)
    throw new Error(
      "BLOCKED: two distinct approved test accounts are required.",
    );
  return { url: url.href, key, a, b };
}

async function verify(config: ReturnType<typeof rlsConfiguration>) {
  const denied = (result: {
    error: { code?: string } | null;
    data: unknown[] | null;
  }) =>
    result.error ? result.error.code === "42501" : result.data?.length === 0;
  const client = () =>
    createClient(config.url, config.key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (input, init) =>
          fetch(input, {
            ...init,
            redirect: "error",
            signal: AbortSignal.timeout(10000),
          }),
      },
    });
  const a = client(),
    b = client(),
    anonymous = client();
  const loginA = await a.auth.signInWithPassword(config.a),
    loginB = await b.auth.signInWithPassword(config.b);
  if (
    loginA.error ||
    loginB.error ||
    !loginA.data.user ||
    !loginB.data.user ||
    loginA.data.user.id === loginB.data.user.id
  )
    throw new Error("Test account authentication failed");
  const userA = loginA.data.user.id,
    userB = loginB.data.user.id;
  const reportA = await runFinance("control", { guided: true }),
    reportB = await runFinance("control", { guided: true });
  const results: { name: string; passed: boolean }[] = [];
  const check = (name: string, passed: boolean) => {
    results.push({ name, passed });
  };
  const savedA = await a
    .from("finance_reports")
    .insert({ id: reportA.id, owner_id: userA, report: reportA });
  const savedB = await b
    .from("finance_reports")
    .insert({ id: reportB.id, owner_id: userB, report: reportB });
  if (savedA.error || savedB.error)
    throw new Error(
      "Own-user report insert failed; isolation results would be inconclusive",
    );
  const review = await a
    .from("finance_reviews")
    .insert({
      report_id: reportA.id,
      owner_id: userA,
      reviewer: `Account ${userA}`,
      disposition: "investigate",
      notes: "Synthetic isolated RLS verification",
    });
  if (review.error) throw new Error("Own-user review insert failed");
  for (const [label, session, own, victim, uid] of [
    ["A", a, reportA.id, reportB.id, userA],
    ["B", b, reportB.id, reportA.id, userB],
  ] as const) {
    const ownRead = await session
      .from("finance_reports")
      .select("id")
      .eq("id", own);
    check(
      `${label} own report positive control`,
      !ownRead.error && ownRead.data?.length === 1,
    );
    const otherRead = await session
      .from("finance_reports")
      .select("id,report")
      .eq("id", victim);
    check(`${label} cannot read other report`, denied(otherRead));
    const history = await session.from("finance_reports").select("owner_id");
    check(
      `${label} unfiltered history stays scoped`,
      !history.error &&
        !!history.data?.length &&
        history.data.every((row) => row.owner_id === uid),
    );
    const update = await session
      .from("finance_reports")
      .update({ report: label === "A" ? reportA : reportB })
      .eq("id", own)
      .select("id");
    check(`${label} cannot update immutable report`, denied(update));
  }
  const ownNotes = await a
    .from("finance_reviews")
    .select("id")
    .eq("report_id", reportA.id);
  check(
    "A own review positive control",
    !ownNotes.error && ownNotes.data?.length === 1,
  );
  const foreignNotes = await b
    .from("finance_reviews")
    .select("notes")
    .eq("report_id", reportA.id);
  check("B cannot read A notes", denied(foreignNotes));
  const forged = await b
    .from("finance_reviews")
    .insert({
      report_id: reportA.id,
      owner_id: userB,
      reviewer: `Account ${userB}`,
      disposition: "investigate",
      notes: "Synthetic forbidden cross-user attempt",
    });
  check(
    "B cannot review A report with own identity",
    forged.error?.code === "42501",
  );
  const forgedOwner = await b
    .from("finance_reports")
    .insert({ id: crypto.randomUUID(), owner_id: userA, report: reportB });
  check(
    "B cannot forge A report ownership",
    forgedOwner.error?.code === "42501",
  );
  const forgedReviewer = await b
    .from("finance_reviews")
    .insert({
      report_id: reportB.id,
      owner_id: userB,
      reviewer: `Account ${userA}`,
      disposition: "investigate",
      notes: "Synthetic forbidden reviewer label",
    });
  check(
    "B cannot forge reviewer label",
    forgedReviewer.error?.code === "23514",
  );
  const updateReview = await a
    .from("finance_reviews")
    .update({ notes: "Forbidden synthetic edit" })
    .eq("report_id", reportA.id)
    .select("id");
  check("A cannot edit review history", denied(updateReview));
  for (const table of ["finance_reports", "finance_reviews"] as const) {
    const read = await anonymous.from(table).select("id");
    check(`Anonymous cannot read ${table}`, denied(read));
  }
  return {
    status: results.every((result) => result.passed) ? "VERIFIED" : "FAILED",
    project: new URL(config.url).hostname,
    timestamp: new Date().toISOString(),
    reportIds: [reportA.id, reportB.id],
    results,
    limitations: [
      "Direct database RLS checks only; browser server-action/export checks remain separate.",
      "Synthetic test records retained for review; no automatic deletes or production access.",
    ],
  };
}
export async function main() {
  let config: ReturnType<typeof rlsConfiguration>;
  try {
    config = rlsConfiguration(process.env, process.argv.includes("--execute"));
  } catch {
    console.log(
      JSON.stringify({
        status: "BLOCKED",
        reason:
          "Approved isolated URL, public key, two test accounts, approval flag and --execute are required. See FINANCE_RLS_VERIFICATION.md.",
      }),
    );
    process.exitCode = 2;
    return;
  }
  try {
    const report = await verify(config);
    console.log(JSON.stringify(report, null, 2));
    if (report.status !== "VERIFIED") process.exitCode = 1;
  } catch {
    console.log(
      JSON.stringify({
        status: "FAILED",
        reason:
          "Isolated database verification did not complete; no raw credentials/errors are printed.",
      }),
    );
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  void main();
