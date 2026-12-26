import type { Results } from "./metrics.ts";

// Static SVGs with no dependency, so the charts rebuild from the data alone.
// Light surface only: they are embedded as images in a Markdown post.

const W = 760;
const INK = "#191919";
const MUTED = "#666666";
const GRID = "#e7e7e7";
const AXIS = "#c2c2c2";
const BLUE = "#257de0";

const esc = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function text(x: number, y: number, s: string, o: { size?: number; fill?: string; anchor?: string; weight?: number } = {}) {
  return `<text x="${x}" y="${y}" font-size="${o.size ?? 13}" fill="${o.fill ?? MUTED}" text-anchor="${o.anchor ?? "start"}" font-weight="${o.weight ?? 400}">${esc(s)}</text>`;
}

const line = (x1: number, y1: number, x2: number, y2: number, stroke: string, extra = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${extra}/>`;

/** Sample size, dates and interim status go on every chart, inside the image. */
export function caption(r: Results, sample: string): string {
  const day = (iso: string | null) => (iso ?? "").slice(0, 10);
  const draft = r.status === "interim" ? `INTERIM, ${r.window.runs} of ${r.window.planned_runs} runs. ` : "";
  const planned = r.status === "final" && r.window.runs < r.window.planned_runs ? ` (${r.window.planned_runs} planned)` : "";
  return `${draft}${sample}. ${r.window.runs} runs${planned}, ${day(r.window.first_run)} to ${day(r.window.last_run)} (UTC).`;
}

function frame(height: number, title: string, subtitle: string, foot: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" role="img" aria-label="${esc(title).replaceAll('"', "&quot;")}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif">
<rect width="${W}" height="${height}" fill="#ffffff"/>
${text(24, 34, title, { size: 18, fill: INK, weight: 600 })}
${text(24, 56, subtitle)}
${body}
${text(24, height - 16, foot, { size: 12 })}
</svg>
`;
}

/** Square at the baseline, 4px rounded at the data end. */
function hbar(x: number, y: number, w: number, h: number): string {
  if (w <= 0) return "";
  const r = Math.min(4, w);
  return `<path d="M${x} ${y}h${w - r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - r)}z" fill="${BLUE}"/>`;
}

function vbar(x: number, base: number, w: number, h: number): string {
  if (h <= 0) return "";
  const r = Math.min(4, h);
  return `<path d="M${x} ${base}v${-(h - r)}a${r} ${r} 0 0 1 ${r} ${-r}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - r}z" fill="${BLUE}"/>`;
}

function bars(title: string, subtitle: string, foot: string, rows: [string, number][]): string {
  const left = 292;
  const max = Math.max(1, ...rows.map(([, v]) => v));
  const body = rows.map(([label, v], i) => {
    const y = 84 + i * 38;
    const w = (v / max) * (W - left - 70);
    return [text(left - 12, y + 15, label, { fill: INK, anchor: "end" }), hbar(left, y, w, 20), text(left + w + 8, y + 15, String(v), { fill: INK, weight: 600 })].join("");
  });
  const bottom = 84 + rows.length * 38 - 8;
  body.push(line(left, 76, left, bottom, AXIS));
  return frame(bottom + 48, title, subtitle, foot, body.join("\n"));
}

export function niceStep(max: number, ticks = 5): number {
  const raw = Math.max(1, max) / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return Math.max(1, [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag);
}

function yAxis(max: number, top: number, base: number, left: number): { y: (v: number) => number; svg: string } {
  const step = niceStep(max);
  const limit = Math.max(step, Math.ceil(max / step) * step);
  const y = (v: number) => base - (v / limit) * (base - top);
  let svg = "";
  for (let v = 0; v <= limit; v += step) {
    svg += line(left, y(v), W - 24, y(v), v === 0 ? AXIS : GRID) + text(left - 8, y(v) + 4, String(v), { anchor: "end" });
  }
  return { y, svg };
}

export function availabilityChart(r: Results): string {
  const a = r.availability;
  return bars(
    "Did the server give a client its tool list?",
    "Number of servers. Bot challenges and rate limits are left out, not counted as down.",
    caption(r, `n = ${a.never_worked.of} servers with a measurable run`),
    [
      ["Every measurable run", a.worked_every_measurable_run.count],
      ["Some runs", a.worked_sometimes.count],
      ["Never", a.never_worked.count],
    ],
  );
}

export function latencyChart(r: Results): string {
  const v = r.latency.server_medians_ms;
  const size = 100;
  const cap = Math.max(10, Math.ceil((r.latency.p95_ms ?? 0) / size) + 2);
  const bins = Array.from({ length: cap + 1 }, () => 0);
  for (const ms of v) bins[Math.min(cap, Math.floor(ms / size))]++;
  const left = 64;
  const top = 100;
  const base = 330;
  const slot = (W - 24 - left) / bins.length;
  const axis = yAxis(Math.max(...bins), top, base, left);
  const w = Math.min(24, slot - 2);
  const body = [axis.svg];
  const every = Math.ceil(bins.length / 10);
  bins.forEach((count, i) => {
    body.push(vbar(left + i * slot + (slot - w) / 2, base, w, base - axis.y(count)));
    if (i === cap) body.push(text(left + (i + 0.5) * slot, base + 18, `${cap * size}+`, { anchor: "middle" }));
    else if (i % every === 0 && cap - i >= 2) body.push(text(left + i * slot, base + 18, String(i * size), { anchor: "middle" }));
  });
  for (const [name, ms] of [["median", r.latency.median_ms], ["p95", r.latency.p95_ms]] as const) {
    if (ms === null) continue;
    const x = left + (ms / size) * slot;
    body.push(line(x, top - 12, x, base, MUTED, 'stroke-width="1.5" stroke-dasharray="6 4"'), text(x + 6, top - 4, `${name} ${ms.toLocaleString("en")} ms`, { fill: INK }));
  }
  body.push(text((left + W - 24) / 2, base + 40, "Median handshake time per server (ms)", { anchor: "middle" }));
  return frame(base + 80, "How long the MCP handshake takes", "Number of servers, in 100 ms bins", caption(r, `n = ${r.latency.servers} servers that worked at least once`), body.join("\n"));
}

/** `broke` is the count after the manual read; without it, the automatic one. */
export function changeKindsChart(r: Results, broke = r.changes.breaking.count): string {
  const k = r.changes.by_kind;
  return bars(
    "What changed in the tools, and on how many servers",
    "Number of servers with at least one change of each kind. A server can appear in several rows.",
    caption(r, `n = ${r.changes.comparable_servers} servers that worked on two or more runs`),
    [
      ["Tool description reworded", k.description_changed.servers],
      ["Input schema changed", k.input_schema_changed.servers],
      ["Output schema changed", k.output_schema_changed.servers],
      ["Tool added", k.added.servers],
      ["Tool removed", k.removed.servers],
      ["Tool renamed", k.renamed.servers],
      ["Broke a plausible old call", broke],
    ],
  );
}

export function cumulativeChart(r: Results): string {
  const values = r.changes.cumulative_servers_changed;
  const left = 64;
  const top = 84;
  const base = 320;
  const right = W - 60;
  const axis = yAxis(Math.max(...values), top, base, left);
  const x = (i: number) => left + 16 + (values.length > 1 ? (i / (values.length - 1)) * (right - left - 16) : 0);
  const body = [axis.svg];
  values.forEach((_, i) => body.push(text(x(i), base + 18, String(i + 1), { anchor: "middle" })));
  body.push(
    `<polyline points="${values.map((v, i) => `${x(i)},${axis.y(v)}`).join(" ")}" fill="none" stroke="${BLUE}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`,
  );
  const last = values.length - 1;
  body.push(
    `<circle cx="${x(last)}" cy="${axis.y(values[last])}" r="5" fill="${BLUE}" stroke="#ffffff" stroke-width="2"/>`,
    text(x(last) + 12, axis.y(values[last]) + 5, String(values[last]), { fill: INK, weight: 600 }),
    text((left + right) / 2, base + 40, "Run number", { anchor: "middle" }),
  );
  return frame(base + 80, "Servers whose tools have changed so far", "Cumulative number of servers with a tool added, removed or renamed, or an input schema changed", caption(r, `n = ${r.changes.comparable_servers} servers that worked on two or more runs`), body.join("\n"));
}
