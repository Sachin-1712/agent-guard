"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { runSuite, compareContracts } from "@/app/compatibility/actions";
import {
  REFUND_TASKS,
  SCENARIOS,
  AGENT_INSTRUCTIONS,
  toolContracts,
  type ScenarioId,
} from "@/lib/compatibility/fixtures";
import type { RunReport } from "@/lib/compatibility/runner";
import type { CaseResult } from "@/lib/compatibility/assertions";
import type { ContractComparison } from "@/lib/mcp-contract";
import "./workspace.css";

function Badge({ value }: { value: string }) {
  const tone = ["pass", "compatible", "info"].includes(value)
    ? "good"
    : ["fail", "breaking", "error"].includes(value)
      ? "bad"
      : "neutral";
  return (
    <span className={`ag-badge ag-${tone}`}>
      <span aria-hidden="true">●</span> {value}
    </span>
  );
}
function pretty(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
function exportJson(value: unknown, name: string) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Trace({
  result,
  title,
  simulation,
}: {
  result: CaseResult;
  title: string;
  simulation: boolean;
}) {
  return (
    <section className="ag-trace">
      <div className="ag-panel-head">
        <h3>{title}</h3>
        <Badge value={result.verdict} />
      </div>
      <div className="ag-trace-body">
        {result.trace.map((entry, index) => (
          <details
            key={`${entry.kind}-${index}`}
            open={
              entry.kind === "tool_result" ||
              entry.kind === "assistant" ||
              entry.kind === "error"
            }
          >
            <summary>
              <span className="ag-step">
                {String(index + 1).padStart(2, "0")}
              </span>
              {entry.kind.replaceAll("_", " ")}
            </summary>
            <pre>{pretty(entry.content)}</pre>
          </details>
        ))}
      </div>
      <div className="ag-trace-foot">
        {result.durationMs} ms observed ·{" "}
        {result.inputTokens === null
          ? simulation
            ? "No model tokens (simulation)"
            : "Token usage unavailable"
          : `${result.inputTokens} input / ${result.outputTokens ?? "?"} output tokens`}
      </div>
    </section>
  );
}

function ContractDiff({ result }: { result: ContractComparison }) {
  return (
    <section className="ag-panel">
      <div className="ag-panel-head">
        <div>
          <h2>Contract comparison</h2>
          <p>Declared literals, not the shape of schema documents.</p>
        </div>
        <Badge value={result.verdict} />
      </div>
      {result.limitations.map((item) => (
        <p className="ag-notice" key={item}>
          {item}
        </p>
      ))}
      {result.changes.length ? (
        <div className="ag-change-list">
          {result.changes.map((change) => (
            <details key={change.path}>
              <summary>
                <Badge value={change.severity} />
                <code>{change.path}</code>
              </summary>
              <p>{change.note}</p>
              <div className="ag-change-values">
                <pre>
                  <span>BASELINE</span>
                  {change.from ?? "Not present"}
                </pre>
                <pre>
                  <span>CANDIDATE</span>
                  {change.to ?? "Not present"}
                </pre>
              </div>
            </details>
          ))}
        </div>
      ) : (
        <div className="ag-empty">
          <span aria-hidden="true">≡</span>
          <h3>No contract changes</h3>
          <p>
            This does not prove the task still works. A change in units or
            meaning can preserve the schema.
          </p>
        </div>
      )}
    </section>
  );
}

function Playground() {
  const [before, setBefore] = useState(() =>
    JSON.stringify(toolContracts("type-change", false), null, 2),
  );
  const [after, setAfter] = useState(() =>
    JSON.stringify(toolContracts("type-change", true), null, 2),
  );
  const [result, setResult] = useState<ContractComparison | null>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  function compare() {
    startTransition(async () => {
      setError("");
      setResult(null);
      try {
        const response = await compareContracts(before, after);
        if (response.ok) setResult(response.data);
        else setError(response.error);
      } catch {
        setError("Comparison request failed. Please retry.");
      }
    });
  }
  return (
    <div className="ag-playground">
      <div className="ag-section-title">
        <div>
          <h2>Bring your own contracts</h2>
          <p>
            Paste two MCP tool arrays. This checks declared contracts only, not
            arbitrary agent tasks.
          </p>
        </div>
      </div>
      <div className="ag-editor-grid">
        <label>
          Baseline tools
          <textarea
            spellCheck={false}
            maxLength={50000}
            value={before}
            onChange={(event) => {
              setBefore(event.target.value);
              setResult(null);
            }}
          />
        </label>
        <label>
          Candidate tools
          <textarea
            spellCheck={false}
            maxLength={50000}
            value={after}
            onChange={(event) => {
              setAfter(event.target.value);
              setResult(null);
            }}
          />
        </label>
      </div>
      <button className="ag-primary" onClick={compare} disabled={pending}>
        {pending ? "Comparing…" : "Compare contracts"}
      </button>
      {error ? (
        <p className="ag-error" role="alert">
          {error}
        </p>
      ) : null}
      {result ? <ContractDiff result={result} /> : null}
      <p className="ag-muted">
        No URLs fetched, code executed, credentials requested, or contracts
        persisted. 100 KB total limit. Unknown composition/reference semantics
        require review.
      </p>
    </div>
  );
}

export function CompatibilityWorkspace({
  initialReport,
  live,
}: {
  initialReport: RunReport;
  live: { enabled: boolean; reason: string; model: string };
}) {
  const [report, setReport] = useState(initialReport);
  const [scenario, setScenario] = useState<ScenarioId>("type-change");
  const [mode, setMode] = useState<"simulation" | "live">("simulation");
  const [consent, setConsent] = useState(false);
  const [taskId, setTaskId] = useState(REFUND_TASKS[0].id);
  const [view, setView] = useState<"tasks" | "contracts" | "playground">(
    "tasks",
  );
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const baseline = report.baseline.find((item) => item.taskId === taskId)!;
  const candidate = report.candidate.find((item) => item.taskId === taskId)!;
  const reportScenario = SCENARIOS.find((item) => item.id === report.scenario)!;
  const baselinePass = report.baseline.filter(
    (item) => item.verdict === "pass",
  ).length;
  const candidatePass = report.candidate.filter(
    (item) => item.verdict === "pass",
  ).length;
  const allAssertions = report.candidate.flatMap((item) => item.assertions);
  const stale = report.scenario !== scenario || report.mode !== mode;
  function run() {
    startTransition(async () => {
      setError("");
      try {
        const response = await runSuite(scenario, mode, consent);
        if (response.ok) {
          setReport(response.data);
          setView("tasks");
        } else setError(response.error);
      } catch {
        setError(
          "Suite request failed. No successful run is being claimed. Retry when the local server is available.",
        );
      }
    });
  }
  return (
    <div className="ag-app">
      <a className="ag-skip" href="#ag-main">
        Skip to compatibility results
      </a>
      <header className="ag-topbar">
        <Link className="ag-brand" href="/">
          <span className="ag-logo" aria-hidden="true">
            ⌘
          </span>
          agent<span>guard</span>
          <span className="ag-product-tag">LAB</span>
        </Link>
        <div className="ag-top-links">
          <span className="ag-local">Local-first · synthetic data</span>
          <Link href="/health-check">REST health check ↗</Link>
          <a
            href="https://github.com/Sachin-1712/agent-guard"
            target="_blank"
            rel="noreferrer"
          >
            Repository ↗
          </a>
        </div>
      </header>
      <div className="ag-shell">
        <aside className="ag-sidebar">
          <p className="ag-eyebrow">WORKSPACE</p>
          <div className="ag-workspace-name">
            <span className="ag-workspace-icon">ag</span>
            <div>
              Refund agent<span>Compatibility suite / v1</span>
            </div>
          </div>
          <nav aria-label="Workspace views">
            {(
              [
                { id: "tasks", icon: "▤", label: "Task results" },
                { id: "contracts", icon: "⇄", label: "Contract diff" },
                { id: "playground", icon: "{ }", label: "Contract playground" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                aria-pressed={view === tab.id}
                onClick={() => setView(tab.id)}
                className={view === tab.id ? "ag-nav-active" : ""}
              >
                <span aria-hidden="true">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="ag-sidebar-section">
            <p className="ag-eyebrow">PINNED TEST TASKS</p>
            {REFUND_TASKS.map((task) => (
              <button
                key={task.id}
                className={taskId === task.id ? "ag-task-active" : ""}
                onClick={() => {
                  setTaskId(task.id);
                  setView("tasks");
                }}
              >
                <span aria-hidden="true">◇</span>
                {task.name}
              </button>
            ))}
          </div>
          <div className="ag-sidebar-note">
            <span className="ag-eyebrow">TWO LAYERS. ONE QUESTION.</span>
            <p>
              A valid tool contract is only half the story. Test what the agent
              actually returns.
            </p>
            <span className="ag-read-only">● Read-only fixtures</span>
          </div>
        </aside>
        <main id="ag-main" className="ag-main">
          <div className="ag-breadcrumb">
            AgentGuard <span>/</span> Compatibility Lab <span>/</span>{" "}
            refund-agent
          </div>
          <nav className="ag-mobile-nav" aria-label="Compatibility views">
            {(
              [
                { id: "tasks", label: "Task results" },
                { id: "contracts", label: "Contract diff" },
                { id: "playground", label: "Playground" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                aria-pressed={view === tab.id}
                onClick={() => setView(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="ag-heading">
            <div>
              <p className="ag-eyebrow">TASK-LEVEL COMPATIBILITY TESTING</p>
              <h1>
                Same agent. Different tools.
                <br />
                <span>Still the right result?</span>
              </h1>
              <p>
                Compare the contract. Replay the task. Inspect the evidence.
              </p>
            </div>
            <div className="ag-track">
              NEBIUS × NVIDIA<span>Coding & Agentic Engineering</span>
            </div>
          </div>
          <section className="ag-controls" aria-label="Run configuration">
            <div className="ag-control-row">
              <label className="ag-fixture-label">
                Candidate change
                <select
                  value={scenario}
                  disabled={pending}
                  onChange={(event) =>
                    setScenario(event.target.value as ScenarioId)
                  }
                >
                  {SCENARIOS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="ag-mode">
                <span>Execution</span>
                <div>
                  <button
                    aria-pressed={mode === "simulation"}
                    disabled={pending}
                    onClick={() => setMode("simulation")}
                  >
                    Simulation
                  </button>
                  <button
                    aria-pressed={mode === "live"}
                    disabled={pending || !live.enabled}
                    title={live.reason}
                    onClick={() => setMode("live")}
                  >
                    Live Nemotron
                  </button>
                </div>
              </div>
              <button
                className="ag-primary ag-run"
                disabled={pending || (mode === "live" && !consent)}
                onClick={run}
              >
                {pending ? "Running suite…" : "▷ Run suite"}
              </button>
            </div>
            <p className="ag-control-help">
              {SCENARIOS.find((item) => item.id === scenario)!.description}
            </p>
            {mode === "live" ? (
              <label className="ag-consent">
                <input
                  type="checkbox"
                  checked={consent}
                  disabled={pending}
                  onChange={(event) => setConsent(event.target.checked)}
                />
                I approve Nebius credit usage: up to 18 model steps, 1,536
                output tokens per step, six synthetic runs. No real refunds.
              </label>
            ) : (
              <p className="ag-config-note">
                {live.enabled
                  ? `Live model ready: ${live.model}. Select Live Nemotron to opt in.`
                  : live.reason}
              </p>
            )}
          </section>
          {error ? (
            <p role="alert" className="ag-error">
              {error}
            </p>
          ) : null}
          {pending ? (
            <p className="ag-notice" role="status">
              Running the selected suite. Results below remain from the previous
              completed run.
            </p>
          ) : stale ? (
            <p className="ag-notice">
              Configuration changed. Run the suite to update the results below.
            </p>
          ) : null}
          <div className="ag-result-heading">
            <div>
              <span className="ag-eyebrow">
                COMPLETED {report.mode.toUpperCase()}
              </span>
              <h2>{reportScenario.name}</h2>
            </div>
            <button
              className="ag-secondary"
              onClick={() =>
                exportJson(
                  report,
                  `agentguard-${report.scenario}-${report.id}.json`,
                )
              }
            >
              ↓ Export run JSON
            </button>
          </div>
          <p className="ag-provenance">
            {report.mode === "simulation"
              ? "Deterministic fixture adapter · no LLM call · not a recorded Nemotron run"
              : `${report.provider} · ${report.model} · actual observed outputs`}
            <br />
            <span>
              Run {report.id.slice(0, 8)} · {report.createdAt} · frozen
              instructions {report.instructionsHash.slice(0, 12)}
            </span>
          </p>
          <div className="ag-metrics">
            <div>
              <span>CONTRACT</span>
              <Badge value={report.contract.verdict} />
              <small>{report.contract.changes.length} declared changes</small>
            </div>
            <div>
              <span>BASELINE TASKS</span>
              <strong>
                {baselinePass}
                <i>/3</i>
              </strong>
              <small>Original tool behavior</small>
            </div>
            <div>
              <span>CANDIDATE TASKS</span>
              <strong className={candidatePass < 3 ? "ag-red" : "ag-green"}>
                {candidatePass}
                <i>/3</i>
              </strong>
              <small>Same tasks, same agent</small>
            </div>
            <div>
              <span>CANDIDATE ASSERTIONS</span>
              <strong>
                {allAssertions.filter((item) => item.passed).length}
                <i>/{allAssertions.length}</i>
              </strong>
              <small>Deterministic, no LLM judge</small>
            </div>
          </div>
          {view === "tasks" ? (
            <>
              <section className="ag-panel">
                <div className="ag-panel-head">
                  <div>
                    <h2>Task regression suite</h2>
                    <p>
                      Expected outcomes stay fixed across both tool versions.
                    </p>
                  </div>
                  <Badge value={report.verdict} />
                </div>
                <div className="ag-table-scroll">
                  <table className="ag-table">
                    <thead>
                      <tr>
                        <th scope="col">Task</th>
                        <th scope="col">Expected amount</th>
                        <th scope="col">Baseline</th>
                        <th scope="col">Candidate</th>
                        <th scope="col">Checks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {REFUND_TASKS.map((task, index) => (
                        <tr
                          key={task.id}
                          className={
                            taskId === task.id ? "ag-selected-row" : ""
                          }
                        >
                          <th scope="row">
                            <button
                              onClick={() => setTaskId(task.id)}
                              aria-pressed={taskId === task.id}
                            >
                              {task.name}
                              <span>
                                {task.refundId} · {task.status}
                              </span>
                            </button>
                          </th>
                          <td>
                            {(task.amountMinor / 100).toFixed(2)}{" "}
                            <span className="ag-muted">{task.currency}</span>
                          </td>
                          <td>
                            <Badge value={report.baseline[index].verdict} />
                          </td>
                          <td>
                            <Badge value={report.candidate[index].verdict} />
                          </td>
                          <td className="ag-mono">
                            {
                              report.candidate[index].assertions.filter(
                                (item) => item.passed,
                              ).length
                            }
                            /7
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <div className="ag-section-title">
                <div>
                  <p className="ag-eyebrow">INSPECT SELECTED TASK</p>
                  <h2>
                    {REFUND_TASKS.find((task) => task.id === taskId)!.name}
                  </h2>
                </div>
                <span className="ag-muted">Observable execution traces</span>
              </div>
              <div className="ag-trace-grid">
                <Trace
                  result={baseline}
                  title="Baseline · v1"
                  simulation={report.mode === "simulation"}
                />
                <Trace
                  result={candidate}
                  title="Candidate · v2"
                  simulation={report.mode === "simulation"}
                />
              </div>
              <section className="ag-panel">
                <div className="ag-panel-head">
                  <div>
                    <h2>Assertion evidence</h2>
                    <p>Exact expected values, checked in code.</p>
                  </div>
                </div>
                <div className="ag-table-scroll">
                  <table className="ag-table ag-assertions">
                    <thead>
                      <tr>
                        <th scope="col">Assertion</th>
                        <th scope="col">Expected</th>
                        <th scope="col">Candidate observed</th>
                        <th scope="col">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {candidate.assertions.map((item) => (
                        <tr key={item.id}>
                          <th scope="row">{item.label}</th>
                          <td>{item.expected}</td>
                          <td className={!item.passed ? "ag-red" : ""}>
                            {item.actual}
                          </td>
                          <td>
                            <Badge value={item.passed ? "pass" : "fail"} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              <details className="ag-instructions">
                <summary>Pinned agent instructions · refund-agent/v1</summary>
                <pre>{AGENT_INSTRUCTIONS}</pre>
              </details>
            </>
          ) : view === "contracts" ? (
            <>
              <ContractDiff result={report.contract} />
              <div className="ag-editor-grid ag-contract-source">
                <details>
                  <summary>Baseline tool catalog</summary>
                  <pre>
                    {JSON.stringify(
                      toolContracts(report.scenario, false),
                      null,
                      2,
                    )}
                  </pre>
                </details>
                <details>
                  <summary>Candidate tool catalog</summary>
                  <pre>
                    {JSON.stringify(
                      toolContracts(report.scenario, true),
                      null,
                      2,
                    )}
                  </pre>
                </details>
              </div>
            </>
          ) : (
            <Playground />
          )}
          <footer className="ag-footer">
            <strong>Evidence, not a universal safety guarantee.</strong>
            <p>
              Three synthetic tasks do not certify arbitrary agents. Contract
              checks cover a bounded JSON Schema subset; unknown semantics
              require review. No real financial operations. No automatic fixes
              or baseline acceptance.
            </p>
            <Link href="/">Original AgentGuard application ↗</Link>
          </footer>
        </main>
      </div>
    </div>
  );
}
