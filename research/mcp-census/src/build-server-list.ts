import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { USER_AGENT } from "./config.ts";
import { toCsv } from "./csv.ts";
import { sha256 } from "./hash.ts";

// Builds servers.csv from the official MCP Registry. Reads the registry's
// public listing only — it never contacts the MCP servers themselves.
//
// Selection, in order (counts for each step go to servers.meta.json):
//   1. latest version of every entry, registry status "active"
//   2. has a remote of type streamable-http or sse (streamable-http preferred)
//   3. remote URL is a fixed https URL (no {template} variables)
//   4. no header the registry marks isRequired (i.e. not declared as needing a key)
//   5. one entry per URL (first by name wins)
//   6. at most MAX_PER_HOST entries per host, so one platform can't dominate
//   7. if more than SAMPLE_SIZE remain: a seeded, reproducible random sample
//
// Servers that still turn out to need auth are dropped by the probe after
// their first run (see run.ts), and that count is reported.

const REGISTRY = "https://registry.modelcontextprotocol.io";
const SAMPLE_SIZE = 200;
const MAX_PER_HOST = 3;
const SEED = "agentguard-mcp-census-v1";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

type Header = { name?: string; isRequired?: boolean };
type Remote = { type?: string; url?: string; headers?: Header[] };
type Entry = {
  server: { name: string; version: string; remotes?: Remote[] };
  _meta?: Record<string, { status?: string; publishedAt?: string } | undefined>;
};
type Page = { servers: Entry[]; metadata?: { nextCursor?: string } };

async function fetchAll(): Promise<Entry[]> {
  const all: Entry[] = [];
  let cursor: string | undefined;
  do {
    const url = new URL("/v0/servers", REGISTRY);
    url.searchParams.set("limit", "100");
    url.searchParams.set("version", "latest");
    if (cursor) url.searchParams.set("cursor", cursor);
    const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
    if (!res.ok) throw new Error(`Registry returned HTTP ${res.status} for ${url}`);
    const page = (await res.json()) as Page;
    all.push(...page.servers);
    cursor = page.metadata?.nextCursor;
  } while (cursor);
  return all;
}

function pickRemote(remotes: Remote[] | undefined): Remote | undefined {
  const usable = (remotes ?? []).filter((r) => r.type === "streamable-http" || r.type === "sse");
  return usable.find((r) => r.type === "streamable-http") ?? usable[0];
}

async function main() {
  const fetchedAt = new Date().toISOString();
  const entries = await fetchAll();
  const funnel: Record<string, number> = { registry_entries_latest: entries.length };

  const active = entries.filter(
    (e) => (e._meta?.["io.modelcontextprotocol.registry/official"]?.status ?? "active") === "active",
  );
  funnel.active = active.length;

  const withRemote = active
    .map((e) => ({ e, remote: pickRemote(e.server.remotes) }))
    .filter((x): x is { e: Entry; remote: Remote & { url: string; type: string } } =>
      Boolean(x.remote?.url && x.remote.type),
    );
  funnel.has_http_remote = withRemote.length;

  const fixedUrl = withRemote.filter(({ remote }) => {
    if (remote.url.includes("{")) return false;
    try {
      return new URL(remote.url).protocol === "https:";
    } catch {
      return false;
    }
  });
  funnel.fixed_https_url = fixedUrl.length;

  const noRequiredKey = fixedUrl.filter(({ remote }) => !(remote.headers ?? []).some((h) => h.isRequired));
  funnel.no_required_header = noRequiredKey.length;

  const byUrl = new Map<string, (typeof noRequiredKey)[number]>();
  for (const x of [...noRequiredKey].sort((a, b) => a.e.server.name.localeCompare(b.e.server.name))) {
    if (!byUrl.has(x.remote.url)) byUrl.set(x.remote.url, x);
  }
  funnel.unique_url = byUrl.size;

  const perHost = new Map<string, number>();
  const capped = [...byUrl.values()].filter(({ remote }) => {
    const host = new URL(remote.url).host;
    const n = perHost.get(host) ?? 0;
    perHost.set(host, n + 1);
    return n < MAX_PER_HOST;
  });
  funnel.after_host_cap = capped.length;

  const sampled = [...capped]
    .sort((a, b) => sha256(SEED + a.e.server.name).localeCompare(sha256(SEED + b.e.server.name)))
    .slice(0, SAMPLE_SIZE)
    .sort((a, b) => a.e.server.name.localeCompare(b.e.server.name));
  funnel.sampled = sampled.length;

  const rows = sampled.map(({ e, remote }) => ({
    server_id: e.server.name,
    url: remote.url,
    transport: remote.type,
    registry_version: e.server.version,
    optional_auth_header: String((remote.headers ?? []).length > 0),
    published_at: e._meta?.["io.modelcontextprotocol.registry/official"]?.publishedAt ?? "",
    source: "official-mcp-registry",
    source_url: `${REGISTRY}/v0/servers/${encodeURIComponent(e.server.name)}/versions/${encodeURIComponent(e.server.version)}`,
  }));

  const header = [
    "server_id",
    "url",
    "transport",
    "registry_version",
    "optional_auth_header",
    "published_at",
    "source",
    "source_url",
  ];
  await writeFile(join(ROOT, "servers.csv"), toCsv(header, rows));
  await writeFile(
    join(ROOT, "servers.meta.json"),
    JSON.stringify(
      { fetched_at: fetchedAt, registry: REGISTRY, sample_size: SAMPLE_SIZE, max_per_host: MAX_PER_HOST, seed: SEED, funnel },
      null,
      2,
    ) + "\n",
  );
  console.log(funnel);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
