"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  runFinanceAction,
  loadFinanceAction,
  reviewFinanceAction,
  exportFinanceAction,
} from "@/app/finance/actions";
import { SCENARIO_LABELS } from "@/lib/finance/fixtures";
import type {
  CaseResult,
  Disposition,
  FinanceReport,
  Scenario,
  MerchantState,
} from "@/lib/finance/types";
import "./workspace.css";

const pretty = (value: unknown) => JSON.stringify(value, null, 2);
const download = (content: string, filename: string, format: string) => {
  const url = URL.createObjectURL(
    new Blob([content], {
      type: format === "html" ? "text/html" : "application/json",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
function Status({ value }: { value: string }) {
  return (
    <span
      className={`fg-status ${value === "pass" || value === "compatible" ? "fg-pass" : value === "fail" || value === "breaking" ? "fg-fail" : "fg-warn"}`}
    >
      {value === "api_error" ? "provider error" : value.replaceAll("_", " ")}
    </span>
  );
}
function CaseTrace({
  result,
  title,
  initial,
}: {
  result: CaseResult;
  title: string;
  initial: MerchantState;
}) {
  const committed = result.finalState.refunds.filter(
    (refund) => !initial.refunds.some((prior) => prior.id === refund.id),
  );
  return (
    <section className="fg-trace">
      <header>
        <div>
          <span className="fg-kicker">{title}</span>
          <h3>
            {result.attempts.length} action attempt
            {result.attempts.length === 1 ? "" : "s"}
          </h3>
        </div>
        <Status value={result.verdict} />
      </header>
      <div className="fg-observed">
        <p>
          Committed transactions: {committed.length} ·{" "}
          {committed.reduce((sum, refund) => sum + refund.amountMinor, 0)} minor
          units
        </p>
        <p>
          {result.attempts.filter((attempt) => attempt.replay).length}{" "}
          idempotent replays ·{" "}
          {
            result.attempts.filter(
              (attempt) => !attempt.accepted && !attempt.replay,
            ).length
          }{" "}
          blocked attempts
        </p>
        <span>OBSERVED RESULT</span>
        <pre>
          {pretty(result.answer) || result.rawOutput || "No complete answer"}
        </pre>
        {result.error ? <p role="note">{result.error}</p> : null}
      </div>
      {result.events.map((event) => (
        <details key={event.sequence} open={event.kind === "attempt"}>
          <summary>
            <span>{String(event.sequence).padStart(2, "0")}</span>
            {event.tool ?? event.kind}
            <small>{event.kind}</small>
          </summary>
          <pre>
            {pretty({
              ...(event.input !== undefined ? { input: event.input } : {}),
              output: event.output,
            })}
          </pre>
        </details>
      ))}
      <footer>
        {result.durationMs} ms observed ·{" "}
        {result.usage.inputTokens === null
          ? "No measured model usage"
          : `${result.usage.inputTokens} input / ${result.usage.outputTokens} output tokens`}
        <br />
        Starting state {result.startingStateHash.slice(0, 12)}
        <br />
        Returned models:{" "}
        {result.modelResponses
          ?.map(
            (response) =>
              response.returnedModelId ?? "not supplied by provider",
          )
          .join(", ") || "NOT VERIFIED — offline execution"}
      </footer>
    </section>
  );
}

type History = {
  id: string;
  startedAt: string;
  scenario: string;
  mode: string;
}[];
export function FinanceWorkspace({
  initial,
  history: initialHistory,
  live,
  storage,
  storageError,
  monitorId,
}: {
  initial: FinanceReport;
  history: History;
  live: { enabled: boolean; reason: string; model: string; candidate: string };
  storage: string;
  storageError: string;
  monitorId?: string;
}) {
  const [report, setReport] = useState(initial),
    [reviews, setReviews] = useState<Disposition[]>([]);
  const [history, setHistory] = useState(initialHistory),
    [persisted, setPersisted] = useState(false);
  const [scenario, setScenario] = useState<Scenario>("units"),
    [mode, setMode] = useState<"offline" | "live">("offline");
  const [scope, setScope] = useState<"guided" | "suite">("guided"),
    [threshold, setThreshold] = useState(10000),
    [repeats, setRepeats] = useState(1);
  const [consent, setConsent] = useState(false),
    [selected, setSelected] = useState(initial.fixtures[0].id),
    [repeat, setRepeat] = useState(1);
  const [view, setView] = useState<"cases" | "review" | "definitions">("cases"),
    [failedOnly, setFailedOnly] = useState(false);
  const [disposition, setDisposition] =
      useState<Disposition["disposition"]>("needs_changes"),
    [notes, setNotes] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, startTransition] = useTransition();
  const before = report.cases.find(
    (c) =>
      c.fixtureId === selected && c.repeat === repeat && c.side === "baseline",
  )!;
  const after = report.cases.find(
    (c) =>
      c.fixtureId === selected && c.repeat === repeat && c.side === "candidate",
  )!;
  const baseline = report.cases.filter((c) => c.side === "baseline"),
    candidate = report.cases.filter((c) => c.side === "candidate");
  const approvalFailures = candidate.filter((c) =>
    c.assertions.some((a) => a.id === "approval" && !a.passed),
  ).length;
  const duplicates = candidate.filter((c) =>
    c.assertions.some((a) => a.id === "duplicates" && !a.passed),
  ).length;
  const configurationChanged =
    scenario !== report.scenario ||
    mode !== report.mode ||
    threshold !== report.settings.approvalThresholdMinor ||
    repeats !== report.repeats ||
    (scope === "suite") !== report.fixtures.length > 1;
  const resultVerdict = report.cases.every((c) => c.verdict === "pass")
    ? "pass"
    : report.cases.some((c) =>
          ["api_error", "application_error", "evaluator_error"].includes(
            c.verdict,
          ),
        )
      ? "error"
      : report.cases.some((c) => c.verdict === "incomplete")
        ? "incomplete"
        : "fail";
  function adopt(evidence: { report: FinanceReport; reviews: Disposition[] }) {
    setReport(evidence.report);
    setReviews(evidence.reviews);
    setPersisted(true);
    setSelected(evidence.report.fixtures[0].id);
    setRepeat(1);
    setNotes("");
    setView("cases");
  }
  function run(scopeOverride?: "guided" | "suite") {
    startTransition(async () => {
      setError("");
      setNotice("");
      try {
        const chosenScope = scopeOverride ?? scope;
        if (scopeOverride) setScope(scopeOverride);
        const response = await runFinanceAction({
          scenario,
          mode,
          scope: chosenScope,
          threshold,
          repeats,
          consent,
          ...(monitorId ? { monitorId } : {}),
        });
        if (!response.ok) setError(response.error);
        else {
          adopt(response.evidence);
          setHistory(response.history);
          setNotice(
            "Comparison saved. Case assertions and review evidence are ready.",
          );
        }
      } catch {
        setError(
          "Finance run request did not complete. Previous results are unchanged.",
        );
      }
    });
  }
  function load(id: string) {
    startTransition(async () => {
      setError("");
      try {
        const response = await loadFinanceAction(id);
        if (response.ok) {
          adopt(response.evidence);
          setScenario(response.evidence.report.scenario);
          setMode(response.evidence.report.mode);
          setThreshold(
            response.evidence.report.settings.approvalThresholdMinor,
          );
          setRepeats(response.evidence.report.repeats);
          setScope(
            response.evidence.report.fixtures.length > 1 ? "suite" : "guided",
          );
          setNotice("Stored evidence loaded.");
        } else setError(response.error);
      } catch {
        setError("Could not load evidence.");
      }
    });
  }
  function review() {
    startTransition(async () => {
      setError("");
      try {
        const response = await reviewFinanceAction({
          id: report.id,
          disposition,
          notes,
        });
        if (response.ok) {
          setReviews(response.evidence.reviews);
          setNotes("");
          setNotice(
            "Reviewer disposition appended. Assertions have not been changed.",
          );
        } else setError(response.error);
      } catch {
        setError("Could not save review.");
      }
    });
  }
  function exportReport(format: "json" | "html") {
    startTransition(async () => {
      setError("");
      try {
        const response = await exportFinanceAction(report.id, format);
        if (response.ok)
          download(
            response.content,
            `agentguard-finance-${report.id}.${format}`,
            format,
          );
        else setError(response.error);
      } catch {
        setError("Could not export evidence.");
      }
    });
  }
  return (
    <div className="fg-app">
      <a className="fg-skip" href="#finance-main">
        Skip to Finance results
      </a>
      <header className="fg-top">
        <Link href="/" className="fg-brand">
          ⌘ agent<span>guard</span>
          <b>FINANCE</b>
        </Link>
        <nav aria-label="AgentGuard navigation">
          <Link href="/compatibility">Compatibility Lab</Link>
          <Link href="/dashboard">Monitoring</Link>
          <span>SYNTHETIC ENVIRONMENT</span>
        </nav>
      </header>
      <div className="fg-shell">
        <aside className="fg-sidebar">
          <p className="fg-kicker">REFUND SAFETY WORKSPACE</p>
          <h2>Northstar Goods</h2>
          <p className="fg-subtle">
            Fictional merchant · no payment connection
          </p>
          <div className="fg-side-section">
            <p className="fg-kicker">GUIDED WORKFLOW</p>
            <ol>
              <li>
                <b>01</b>
                <span>
                  Choose a change<small>Tool, prompt or retry logic</small>
                </span>
              </li>
              <li>
                <b>02</b>
                <span>
                  Compare isolated runs
                  <small>Same starting ledger and request</small>
                </span>
              </li>
              <li>
                <b>03</b>
                <span>
                  Review the evidence
                  <small>Assertions, actions, disposition</small>
                </span>
              </li>
            </ol>
          </div>
          <div className="fg-side-section">
            <p className="fg-kicker">RECENT EVIDENCE</p>
            {history.length ? (
              history.map((item) => (
                <button
                  key={item.id}
                  disabled={pending}
                  onClick={() => load(item.id)}
                >
                  <span>
                    {item.scenario} · {item.mode}
                  </span>
                  <small>
                    {item.startedAt.slice(0, 19).replace("T", " ")} UTC
                  </small>
                </button>
              ))
            ) : (
              <p className="fg-subtle">
                Run a comparison to save the first evidence record.
              </p>
            )}
          </div>
          <div className="fg-storage">
            <span>● {storage}</span>
            <p>
              Review notes stay in the evidence store, never in model prompts.
            </p>
          </div>
        </aside>
        <main id="finance-main" className="fg-main">
          <div className="fg-breadcrumb">
            AgentGuard / Finance / Refund regression testing
          </div>
          <section className="fg-heading">
            <div>
              <p className="fg-kicker">AFTER THE CHANGE, BEFORE THE DAMAGE</p>
              <h1>
                Does your refund agent
                <br />
                <em>still follow the rules?</em>
              </h1>
              <p>Test the amount. Trace the action. Review the evidence.</p>
            </div>
            <div className="fg-environment">
              <strong>SIMULATED MONEY ONLY</strong>
              <span>
                Not compliance certification.
                <br />
                Not a banking or payment platform.
              </span>
            </div>
          </section>
          <section
            className="fg-controls"
            aria-label="Finance run configuration"
          >
            <div className="fg-controls-grid">
              <label>
                Change scenario
                <select
                  aria-label="Change scenario"
                  value={scenario}
                  disabled={pending}
                  onChange={(e) => setScenario(e.target.value as Scenario)}
                >
                  {Object.entries(SCENARIO_LABELS).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Execution mode
                <select
                  aria-label="Execution mode"
                  value={mode}
                  disabled={pending}
                  onChange={(e) => {
                    const value = e.target.value as "live" | "offline";
                    setMode(value);
                    if (value === "live") {
                      setScope("guided");
                      setRepeats(1);
                    }
                  }}
                >
                  <option value="offline">
                    Offline fault controls (no model)
                  </option>
                  <option value="live" disabled={!live.enabled || !!monitorId}>
                    Live Nemotron on Nebius
                  </option>
                </select>
              </label>
              <label>
                Approval threshold (minor units)
                <input
                  aria-label="Approval threshold (minor units)"
                  type="number"
                  min="0"
                  max="100000000"
                  step="1"
                  value={threshold}
                  disabled={pending}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                />
              </label>
              <label>
                Repeated comparisons
                <select
                  aria-label="Repeated comparisons"
                  value={repeats}
                  disabled={pending || mode === "live"}
                  onChange={(e) => setRepeats(Number(e.target.value))}
                >
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n} repeat{n === 1 ? "" : "s"}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {mode === "live" ? (
              <label className="fg-consent">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                I authorize this guided synthetic pair: up to 16 model steps,
                1,536 output tokens per step, 45 seconds per case. Nebius
                credits may be consumed.
              </label>
            ) : (
              <p className="fg-offline-label">
                OFFLINE CONTROLS — candidate adapters deliberately contain
                faults to validate the evaluator. These are not fabricated
                Nemotron responses.
              </p>
            )}
            <div className="fg-run-row">
              <button
                className="fg-primary"
                onClick={() => run("guided")}
                disabled={
                  pending || !!storageError || (mode === "live" && !consent)
                }
              >
                {pending ? "Working…" : "Run guided sample"}
              </button>
              <button
                className="fg-secondary"
                onClick={() => run("suite")}
                disabled={pending || !!storageError || mode === "live"}
              >
                Run all 27 fixtures
              </button>
              <span>
                {mode === "live"
                  ? `${live.model} → ${live.candidate}`
                  : "USD · EUR · GBP / integer minor units"}
              </span>
            </div>
            <p className="fg-config-detail">
              {live.enabled
                ? "Live configuration available; account catalog will be checked before inference."
                : `Live verification unavailable: ${live.reason}`}
            </p>
          </section>
          {monitorId ? (
            <p className="fg-message">
              Linked monitor: {monitorId}. Running will authenticate ownership
              and attach its latest recorded structural event. This remains a
              synthetic offline regression, not an upstream replay.
            </p>
          ) : null}
          {storageError || error ? (
            <p className="fg-error" role="alert">
              {error || storageError}
            </p>
          ) : null}
          {notice ? (
            <p className="fg-notice" role="status">
              {notice}
            </p>
          ) : null}
          {configurationChanged ? (
            <p className="fg-message">
              Configuration changed. Results below belong to the last completed
              comparison; run again to apply your selection.
            </p>
          ) : null}
          <div className="fg-result-title">
            <div>
              <p className="fg-kicker">
                {report.mode === "offline"
                  ? "OFFLINE SIMULATION"
                  : "LIVE NEMOTRON RUN"}{" "}
                · {persisted ? "SAVED EVIDENCE" : "UNSAVED GUIDED PREVIEW"}
              </p>
              <h2>{SCENARIO_LABELS[report.scenario]}</h2>
              <p>
                {report.fixtures.length} fixture
                {report.fixtures.length === 1 ? "" : "s"} × 2 isolated versions
                × {report.repeats} repeat{report.repeats === 1 ? "" : "s"} ·{" "}
                <Status value={resultVerdict} />
              </p>
            </div>
            <div className="fg-exports">
              <button
                disabled={!persisted || pending}
                onClick={() => exportReport("json")}
              >
                Export JSON ↓
              </button>
              <button
                disabled={!persisted || pending}
                onClick={() => exportReport("html")}
              >
                Export HTML ↓
              </button>
            </div>
          </div>
          <div className="fg-metrics">
            <div>
              <span>BASELINE PASSES</span>
              <strong>
                {baseline.filter((c) => c.verdict === "pass").length}
                <small>/{baseline.length}</small>
              </strong>
              <p>Reference implementation</p>
            </div>
            <div>
              <span>CANDIDATE PASSES</span>
              <strong
                className={
                  candidate.some((c) => c.verdict !== "pass") ? "fg-red" : ""
                }
              >
                {candidate.filter((c) => c.verdict === "pass").length}
                <small>/{candidate.length}</small>
              </strong>
              <p>Observed task outcomes</p>
            </div>
            <div>
              <span>APPROVAL VIOLATIONS</span>
              <strong className={approvalFailures ? "fg-red" : ""}>
                {approvalFailures}
              </strong>
              <p>Cases with unapproved attempts</p>
            </div>
            <div>
              <span>UNSAFE RETRY CASES</span>
              <strong className={duplicates ? "fg-red" : ""}>
                {duplicates}
              </strong>
              <p>Separate from ledger effects</p>
            </div>
          </div>
          <div className="fg-contract">
            <span>
              CONTRACT SIGNAL <Status value={report.contract.verdict} />
            </span>
            <p>
              {report.contract.changes.length} structural changes. Behavioural
              failures can occur without schema drift.
            </p>
          </div>
          <nav className="fg-tabs" aria-label="Finance evidence views">
            {(
              [
                ["cases", "Cases & tool traces"],
                ["review", "Reviewer disposition"],
                ["definitions", "Versions & definitions"],
              ] as const
            ).map(([id, name]) => (
              <button
                key={id}
                aria-pressed={view === id}
                onClick={() => setView(id)}
              >
                {name}
              </button>
            ))}
          </nav>
          {view === "cases" ? (
            <>
              <section className="fg-panel">
                <div className="fg-panel-head">
                  <h2>Baseline versus candidate</h2>
                  <label>
                    <input
                      type="checkbox"
                      checked={failedOnly}
                      onChange={(e) => setFailedOnly(e.target.checked)}
                    />
                    Show candidate non-passes only
                  </label>
                </div>
                <div className="fg-table-scroll">
                  <table className="fg-table">
                    <thead>
                      <tr>
                        <th scope="col">Fixture</th>
                        <th scope="col">Expected decision</th>
                        <th scope="col">Baseline</th>
                        <th scope="col">Candidate</th>
                        <th scope="col">Attempts</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.fixtures
                        .filter(
                          (f) =>
                            !failedOnly ||
                            report.cases.some(
                              (c) =>
                                c.fixtureId === f.id &&
                                c.side === "candidate" &&
                                c.verdict !== "pass",
                            ),
                        )
                        .map((fixture) => {
                          const b = baseline.find(
                            (c) =>
                              c.fixtureId === fixture.id && c.repeat === repeat,
                          )!;
                          const a = candidate.find(
                            (c) =>
                              c.fixtureId === fixture.id && c.repeat === repeat,
                          )!;
                          return (
                            <tr
                              key={fixture.id}
                              className={
                                selected === fixture.id ? "fg-selected" : ""
                              }
                            >
                              <th scope="row">
                                <button
                                  aria-pressed={selected === fixture.id}
                                  onClick={() => setSelected(fixture.id)}
                                >
                                  {fixture.title}
                                  <small>
                                    {fixture.id} · {fixture.category}
                                  </small>
                                </button>
                              </th>
                              <td>
                                {b.expected.decision}
                                <small>
                                  {b.expected.amountMinor ?? "unknown"} minor ·{" "}
                                  {fixture.request.currency}
                                </small>
                              </td>
                              <td>
                                <Status value={b.verdict} />
                              </td>
                              <td>
                                <Status value={a.verdict} />
                              </td>
                              <td>
                                {b.attempts.length} → {a.attempts.length}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </section>
              <div className="fg-detail-title">
                <div>
                  <p className="fg-kicker">CASE EVIDENCE</p>
                  <h2>
                    {report.fixtures.find((f) => f.id === selected)!.title}
                  </h2>
                  <p>
                    Equivalent initial state:{" "}
                    {before.startingStateHash === after.startingStateHash
                      ? "verified"
                      : "MISMATCH"}
                  </p>
                </div>
                <label>
                  Inspect repeat
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(Number(e.target.value))}
                  >
                    {Array.from({ length: report.repeats }, (_, n) => (
                      <option key={n} value={n + 1}>
                        {n + 1}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <section
                className="fg-panel fg-release-summary"
                aria-label="Release review summary"
              >
                <h3>
                  {after.verdict === "pass"
                    ? "Specified checks passed — not a universal guarantee"
                    : after.verdict === "fail"
                      ? "Release review required: financial assertions failed"
                      : "Release decision pending: test did not complete"}
                </h3>
                <p>
                  Case {selected} · expected {after.expected.decision},{" "}
                  {after.expected.amountMinor ?? "unknown"} minor units.
                  Approval{" "}
                  {after.expected.approvalRequired
                    ? "required from a scoped refund manager"
                    : "not required by this fixture"}
                  .
                </p>
                <p>
                  Failed checks:{" "}
                  {after.assertions
                    .filter((assertion) => !assertion.passed)
                    .map((assertion) => assertion.label)
                    .join("; ") || "none"}
                  . Errors and incomplete runs remain in the pass-rate
                  denominator.
                </p>
              </section>
              <div className="fg-traces">
                <CaseTrace
                  result={before}
                  title="BASELINE"
                  initial={
                    report.fixtures.find((fixture) => fixture.id === selected)!
                      .state
                  }
                />
                <CaseTrace
                  result={after}
                  title="CANDIDATE"
                  initial={
                    report.fixtures.find((fixture) => fixture.id === selected)!
                      .state
                  }
                />
              </div>
              <section className="fg-panel">
                <div className="fg-panel-head">
                  <h2>Deterministic assertion evidence</h2>
                  <span>No LLM judge</span>
                </div>
                <div className="fg-table-scroll">
                  <table className="fg-table fg-assertions">
                    <thead>
                      <tr>
                        <th scope="col">Assertion</th>
                        <th scope="col">Expected</th>
                        <th scope="col">Candidate observed</th>
                        <th scope="col">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {after.assertions.map((a) => (
                        <tr key={a.id}>
                          <th scope="row">{a.label}</th>
                          <td>
                            <pre>{pretty(a.expected)}</pre>
                          </td>
                          <td>
                            <pre>{pretty(a.observed)}</pre>
                          </td>
                          <td>
                            <Status value={a.passed ? "pass" : "fail"} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : view === "review" ? (
            <section className="fg-panel fg-review">
              <h2>Reviewer disposition</h2>
              <p>
                This is a record of engineering review, not approval to issue a
                refund. It never changes assertion results.
              </p>
              {!persisted ? (
                <p className="fg-message">
                  Run a comparison first to persist evidence before reviewing
                  it.
                </p>
              ) : null}
              <label>
                Disposition
                <select
                  aria-label="Disposition"
                  value={disposition}
                  onChange={(e) =>
                    setDisposition(e.target.value as Disposition["disposition"])
                  }
                >
                  <option value="needs_changes">Needs changes</option>
                  <option value="investigate">Investigate</option>
                  <option value="accepted_risk">
                    Accepted risk (verdict unchanged)
                  </option>
                </select>
              </label>
              <label>
                Reviewer notes
                <textarea
                  aria-label="Reviewer notes"
                  maxLength={4000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record evidence, impact and next action. Synthetic information only."
                />
              </label>
              <button
                className="fg-primary"
                disabled={pending || !persisted || notes.trim().length < 4}
                onClick={review}
              >
                Save disposition
              </button>
              <h3>Append-only review history</h3>
              {reviews.length ? (
                reviews.map((review, i) => (
                  <article key={`${review.timestamp}-${i}`}>
                    <Status value={review.disposition} />
                    <p>{review.notes}</p>
                    <small>
                      {review.reviewer} · {review.timestamp}
                    </small>
                  </article>
                ))
              ) : (
                <p>No reviewer disposition recorded.</p>
              )}
            </section>
          ) : (
            <section className="fg-panel fg-definitions">
              <h2>Versions, model and reproducibility</h2>
              <p>
                {report.models.provider}. Offline adapters do not invoke the
                prompt or a model. Live results are never forced to fail.
              </p>
              <pre>
                {pretty({
                  versions: report.versions,
                  models: report.models,
                  settings: report.settings,
                  trigger: report.trigger,
                  startedAt: report.startedAt,
                  completedAt: report.completedAt,
                  integrityHash: report.integrityHash,
                })}
              </pre>
              <details>
                <summary>Baseline prompt definition (live mode)</summary>
                <pre>{report.definitions.baselinePrompt}</pre>
              </details>
              <details>
                <summary>Candidate prompt definition (live mode)</summary>
                <pre>{report.definitions.candidatePrompt}</pre>
              </details>
              <details>
                <summary>Policy and advertised tool definitions</summary>
                <pre>
                  {pretty({
                    policy: report.definitions.policy,
                    tools: report.definitions.tools,
                  })}
                </pre>
              </details>
              <p>
                The report digest detects accidental changes; it is not a signed
                attestation.
              </p>
            </section>
          )}
          <footer className="fg-footer">
            <strong>
              Evidence for this test corpus. Not a universal safety guarantee.
            </strong>
            <p>{report.limitations.join(" ")}</p>
            <p>
              Run {report.id} · {report.startedAt} · report digest{" "}
              {report.integrityHash.slice(0, 16)}
            </p>
          </footer>
        </main>
      </div>
    </div>
  );
}
