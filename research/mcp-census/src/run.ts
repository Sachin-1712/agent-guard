import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CONNECT_ATTEMPT_TIMEOUT_MS, HOST_CONCURRENCY, PROBE_VERSION, SAME_HOST_GAP_MS } from "./config.ts";
import { parseCsv } from "./csv.ts";
import { canonicalJson, sha256, type Json } from "./hash.ts";
import { probeServer, type ProbeResult, type Transport_ } from "./probe.ts";

// Daily entry point. Reads servers.csv, probes each server once, appends one
// JSON line per server to data/YYYY-MM-DD.jsonl (UTC), stores any schema or
// description not seen before in data/blobs/<sha256>.json, and appends a
// one-line run summary to data/runs.jsonl.
//
// A server whose FIRST ever probe returned auth_required is skipped from then
// on: the study only covers servers usable without credentials. A server that
// starts requiring auth later is kept — that is a finding, not noise.

const PKG = join(dirname(fileURLToPath(import.meta.url)), "..");
// CENSUS_DIR lets a dry run use its own servers.csv and data/ (see README).
const ROOT = process.env.CENSUS_DIR ?? PKG;
const DATA = join(ROOT, "data");
const BLOBS = join(DATA, "blobs");

type Server = { server_id: string; url: string; transport: Transport_ };

async function sdkVersion(): Promise<string> {
  const pkg = JSON.parse(
    await readFile(join(PKG, "node_modules/@modelcontextprotocol/sdk/package.json"), "utf8"),
  ) as { version: string };
  return pkg.version;
}

async function loadServers(): Promise<Server[]> {
  const rows = parseCsv(await readFile(join(ROOT, "servers.csv"), "utf8"));
  return rows.map((r) => {
    if (r.transport !== "streamable-http" && r.transport !== "sse") {
      throw new Error(`servers.csv: unknown transport "${r.transport}" for ${r.server_id}`);
    }
    return { server_id: r.server_id, url: r.url, transport: r.transport };
  });
}

/** server_id -> outcome of its earliest recorded probe. */
async function firstOutcomes(): Promise<Map<string, string>> {
  const first = new Map<string, string>();
  if (!existsSync(DATA)) return first;
  const files = (await readdir(DATA)).filter((f) => /^\d{4}-\d{2}-\d{2}\.jsonl$/.test(f)).sort();
  for (const file of files) {
    const text = await readFile(join(DATA, file), "utf8");
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      const rec = JSON.parse(line) as { server_id: string; outcome: string };
      if (!first.has(rec.server_id)) first.set(rec.server_id, rec.outcome);
    }
  }
  return first;
}

async function storeBlob(value: Json): Promise<string> {
  const text = canonicalJson(value);
  const hash = sha256(text);
  const path = join(BLOBS, `${hash}.json`);
  if (!existsSync(path)) await writeFile(path, text + "\n");
  return hash;
}

async function storeToolBlobs(result: ProbeResult): Promise<void> {
  for (const tool of result.rawTools ?? []) {
    await storeBlob(tool.inputSchema ?? null);
    if (tool.outputSchema !== undefined) await storeBlob(tool.outputSchema);
    if (typeof tool.description === "string") {
      // Stored under sha256 of the raw string, matching description_hash.
      const path = join(BLOBS, `${sha256(tool.description)}.json`);
      if (!existsSync(path)) await writeFile(path, JSON.stringify(tool.description) + "\n");
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  setDefaultAutoSelectFamilyAttemptTimeout(CONNECT_ATTEMPT_TIMEOUT_MS);
  const servers = await loadServers();
  const first = await firstOutcomes();
  const skipped = servers.filter((s) => first.get(s.server_id) === "auth_required");
  const todo = servers.filter((s) => first.get(s.server_id) !== "auth_required");

  const runId = randomUUID();
  const startedAt = new Date();
  const day = startedAt.toISOString().slice(0, 10);
  const outFile = join(DATA, `${day}.jsonl`);
  const sdk = await sdkVersion();
  await mkdir(BLOBS, { recursive: true });

  // Group by host so one host never sees two of our sessions at once.
  const byHost = new Map<string, Server[]>();
  for (const s of todo) {
    const host = new URL(s.url).host;
    byHost.set(host, [...(byHost.get(host) ?? []), s]);
  }
  const queue = [...byHost.values()];
  const outcomes: Record<string, number> = {};
  let done = 0;

  async function worker() {
    for (let group = queue.shift(); group; group = queue.shift()) {
      for (const [i, server] of group.entries()) {
        if (i > 0) await sleep(SAME_HOST_GAP_MS);
        const probedAt = new Date().toISOString();
        const result = await probeServer(server.url, server.transport);
        await storeToolBlobs(result);
        const { rawTools: _raw, ...rest } = result;
        void _raw;
        const record = {
          schema_version: 1,
          run_id: runId,
          probed_at: probedAt,
          probe_version: PROBE_VERSION,
          runtime: process.version,
          sdk_version: sdk,
          server_id: server.server_id,
          url: server.url,
          transport: server.transport,
          ...rest,
        };
        await appendFile(outFile, JSON.stringify(record) + "\n");
        outcomes[result.outcome] = (outcomes[result.outcome] ?? 0) + 1;
        done++;
        console.log(
          `[${done}/${todo.length}] ${result.outcome.padEnd(16)} ${String(result.init_ms ?? "-").padStart(5)}ms  tools=${result.tool_count ?? "-"}  ${server.server_id}`,
        );
      }
    }
  }

  await Promise.all(Array.from({ length: HOST_CONCURRENCY }, worker));

  const summary = {
    run_id: runId,
    started_at: startedAt.toISOString(),
    finished_at: new Date().toISOString(),
    probe_version: PROBE_VERSION,
    runtime: process.version,
    connect_attempt_timeout_ms: CONNECT_ATTEMPT_TIMEOUT_MS,
    sdk_version: sdk,
    servers_listed: servers.length,
    servers_probed: todo.length,
    skipped_auth_on_first_probe: skipped.length,
    outcomes,
  };
  await appendFile(join(DATA, "runs.jsonl"), JSON.stringify(summary) + "\n");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
