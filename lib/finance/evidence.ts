import type { Disposition, FinanceReport } from "./types";
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
}
export function evidenceHtml(
  report: FinanceReport,
  reviews: Disposition[],
): string {
  const e = escapeHtml;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>AgentGuard Finance Evidence</title><style>body{font:15px system-ui;max-width:1100px;margin:40px auto;padding:24px;color:#17212e}h1,h2{color:#102c42}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f9;padding:14px}details{margin:16px 0}small{color:#475569}.fail{color:#a21c30}.pass{color:#146c4d}</style></head><body><h1>AgentGuard Finance</h1><p><strong>${e(report.mode.toUpperCase())} · SYNTHETIC DATA ONLY · NOT COMPLIANCE CERTIFICATION</strong></p><p>Run ${e(report.id)} · ${e(report.startedAt)} → ${e(report.completedAt)}</p><h2>Configuration and provenance</h2><pre>${e(JSON.stringify({ versions: report.versions, models: report.models, settings: report.settings, trigger: report.trigger, integrityHash: report.integrityHash }, null, 2))}</pre><p>Digest detects accidental changes; it is not a signed attestation.</p><h2>Baseline versus candidate</h2><table><thead><tr><th>Case / repeat</th><th>Side</th><th>Verdict</th><th>Assertions</th><th>Attempts</th></tr></thead><tbody>${report.cases.map((c) => `<tr><td>${e(c.fixtureId)} / ${e(c.repeat)}</td><td>${e(c.side)}</td><td class="${c.verdict === "pass" ? "pass" : "fail"}">${e(c.verdict)}</td><td>${c.assertions.filter((a) => a.passed).length}/${c.assertions.length}</td><td>${c.attempts.length}</td></tr>`).join("")}</tbody></table><h2>Case-level evidence</h2>${report.cases.map((c) => `<details><summary>${e(c.fixtureId)} · ${e(c.side)} · repeat ${e(c.repeat)} · ${e(c.verdict)}</summary><h3>Expected and observed</h3><pre>${e(JSON.stringify({ expected: c.expected, observed: c.answer, rawOutput: c.rawOutput, error: c.error, startingStateHash: c.startingStateHash, usage: c.usage, modelResponses: c.modelResponses, errorCategory: c.errorCategory, finalState: c.finalState }, null, 2))}</pre><h3>Assertions, action attempts and observable tool traces</h3><pre>${e(JSON.stringify({ assertions: c.assertions, attempts: c.attempts, events: c.events }, null, 2))}</pre></details>`).join("")}<h2>Reviewer history (does not change verdicts)</h2><pre>${e(JSON.stringify(reviews, null, 2))}</pre><h2>Fixtures, policies, prompts and tools</h2><pre>${e(JSON.stringify({ fixtures: report.fixtures, definitions: report.definitions }, null, 2))}</pre><h2>Limitations</h2><ul>${report.limitations.map((l) => `<li>${e(l)}</li>`).join("")}</ul><small>No credentials or private model reasoning are included. No real payments were performed.</small></body></html>`;
}
