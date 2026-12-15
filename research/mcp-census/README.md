# MCP census

A small, reproducible study: **do the remote MCP servers that agents depend on
stay up, and do their tools stay the same?** One read-only probe per server
per day, for 14 days, against a random sample of the official MCP Registry.

This directory is self-contained (its own `package.json`, tests and data) and
is separate from the AgentGuard app. It reuses one file from the app:
`lib/ssrf.ts`, the address guard every outbound request goes through.

## What gets probed

`servers.csv` is built by `npm run build-list` from the public listing of the
[official MCP Registry](https://registry.modelcontextprotocol.io). That step
reads the registry only; it does not contact any MCP server. Every row has a
`source_url` pointing at the registry entry it came from.

Selection funnel (exact counts for the current list are in `servers.meta.json`):

1. latest version of each registry entry, status `active`
2. has a `streamable-http` or `sse` remote (`streamable-http` preferred)
3. fixed `https://` URL, with no `{template}` variables
4. no header the registry marks `isRequired`, so it isn't declared as needing a key
5. one entry per URL
6. at most 3 entries per host, so one hosting platform can't dominate
7. seeded random sample of 200 (`seed` in `servers.meta.json`), so the list can be rebuilt exactly from the same registry snapshot

Registry entries don't always declare auth. Servers whose **first** probe
answers 401/403 are counted, then skipped on every later run. A 403 that is a
bot-protection challenge (`cf-mitigated: challenge`, or a "Just a moment…"
interstitial) is recorded as `bot_challenge` instead, and the server stays in
the sample. The study only
covers servers that work without credentials. A server that *starts*
requiring auth partway through stays in the sample and is reported as a change.

## What one probe does

One MCP session per server per day, using the official TypeScript SDK
(`@modelcontextprotocol/sdk`, pinned in `package.json`):

| # | Request | Why |
|---|---------|-----|
| 1 | `POST initialize` | handshake; gives protocol version and server info |
| 2 | `POST notifications/initialized` | required by the protocol after initialize |
| 3 | `POST tools/list` (+ at most 4 more pages if paginated) | the tool contract we fingerprint |
| 4 | `DELETE` session | only if the server issued a session id; ends it cleanly |

For legacy `sse` servers, step 1 is preceded by the `GET` that opens the event
stream, because that transport can't work without it.

What it never does:

- **never sends `tools/call`**, or any request other than the ones above
- never retries a failed request
- never attempts auth: a 401/403 ends the session
- never opens the optional standalone `GET` stream on Streamable HTTP. The
  probe answers that locally with `405`, which the spec defines as "server
  offers no stream".
- never contacts a private, loopback, link-local or metadata address. Every
  hop, redirects included, is DNS-checked by `lib/ssrf.ts`.

Politeness:

- every request carries `User-Agent: AgentGuard-MCP-Census/<version> (+https://github.com/Sachin-1712/agent-guard; …)`
- at most 6 hosts are probed in parallel
- servers on the **same host** are probed one after another, 2 s apart
- per-request timeout 60 s, the official SDK's default, so a server only counts as timed out if a stock client would also give up. Whole-session deadline 120 s.

All of these numbers live in `src/config.ts`.

> **On "1 request per server".** MCP needs `initialize` before `tools/list`,
> so a single HTTP request can't measure what this study measures. The rule
> applied is **one session per server per run**: the 3–4 sequential requests
> in the table above, with no retries and no parallel requests to the same host.

## Output

`data/YYYY-MM-DD.jsonl` holds one line per server per run (UTC date). The main fields:

| field | meaning |
|---|---|
| `outcome` | `ok`, `auth_required`, `bot_challenge`, `rate_limited`, `http_error`, `timeout`, `dns_error`, `tls_error`, `connection_error`, `blocked_address`, `protocol_error`, `tools_list_error` |
| `stage` | furthest step reached: `connect` → `initialize` → `tools_list` → `done` |
| `reachable` | got at least one HTTP response, of any status |
| `initialized` | `initialize` completed |
| `http_status` | last HTTP status ≥ 400, if the probe failed on one |
| `init_ms` | from sending `initialize` to its result being received and processed |
| `list_ms` | duration of `tools/list`, all pages |
| `protocol_version` | version negotiated in the handshake |
| `tools[]` | per tool: `name`, `tool_hash`, `input_schema_hash`, `description_hash`, `output_schema_hash`, `input_property_count` |
| `tools_list_hash` | order-independent hash of the whole list |
| `requests[]` | every request: method, status, timing, and an error code if no response arrived. This is the audit trail for the request budget. |

`tool_hash` = sha256 of the canonical JSON of `{name, inputSchema}`.
"Canonical" means object keys are sorted recursively, and the JSON Schema set
keywords `required` and `type` are order-insensitive. Descriptions are hashed
separately, so a rewritten description shows up as its own kind of change
instead of being counted as schema drift.

`data/blobs/<sha256>.json` stores every input schema, output schema and
description the first time it is seen. The daily lines stay small, and any
change can still be shown in full.

`data/runs.jsonl` holds one summary line per run: counts per outcome, and how many servers were skipped as auth-gated.

## Diffing

`src/diff.ts`:

- `diffToolLists` compares two runs of one server and reports `added`, `removed`,
  `renamed`, `input_schema_changed`, `output_schema_changed` and `description_changed`.
  A rename is inferred only when exactly one removed tool and exactly one
  added tool have an identical, non-empty input schema.
- `diffInputSchemas` compares two schemas property by property and classifies
  each change. `breaking: true` means a caller still sending arguments shaped
  for the old schema would be rejected or misread. Examples: a new required
  property, a removed property, a type change, a removed enum value.

## Running it

```bash
cd research/mcp-census
npm ci
npm test            # unit tests + end-to-end tests against local MCP servers
npm run typecheck
npm run build-list  # refresh servers.csv from the registry (changes the sample!)
npm run probe       # one run, appends to data/
```

`CENSUS_DIR=/some/dir npm run probe` reads `servers.csv` from that directory
and writes `data/` there instead. Use it for dry runs.

The daily run is `.github/workflows/mcp-census.yml` (cron 07:23 UTC, though
GitHub can delay scheduled runs by hours). The study window is the first 14
scheduled runs on probe v0.4.0, starting 2026-12-14. Runs are identified by
`run_id` and `started_at`, not by file date. Three pilot runs on 2026-12-13
were used to fix probe bugs and are excluded; see `data/pilot/README.md`.

## Known data quirks (left unfixed during the study window)

Changing the probe mid-window would split the data, so these are documented
for the analysis to handle rather than fixed:

- When a session fails, the SDK aborts its own transport. The probe's
  follow-up `DELETE` then fails instantly with `AbortError` and `ms: 0`, and
  is never actually sent. The analysis must exclude those entries when it
  counts requests sent.
- The pinned SDK (1.32.2) supports protocol versions up to `2025-11-25`. A
  server that answers `initialize` with a newer version (for example
  `2026-07-28`) is recorded as `protocol_error`, and the version appears only
  in `error`. A stock client on this SDK fails the same way, so this is a
  real compatibility result, not a probe failure.

## Known limitations

- Sample size is 200, drawn from one registry (the official one). Servers
  listed only in other directories are not represented.
- The probe runs from GitHub-hosted runners: one region, cloud IP ranges.
  Some servers may rate-limit or block those ranges, and a server that blocks
  them looks "down" here.
- One probe a day can't see outages shorter than a day, or changes that are
  reverted the same day.
- "Breaking" is judged from the schema alone. An agent that re-reads
  `tools/list` every session may adapt to a change that breaks a pinned
  workflow or a cached tool definition.
- Latency is measured from one location and includes TLS setup and the
  server's cold start, if it has one.
