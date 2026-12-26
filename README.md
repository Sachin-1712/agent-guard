# AgentGuard

Schema-drift monitoring for the MCP servers and REST APIs that AI agents
depend on. When a tool's schema changes shape, the agent doesn't crash — it
silently adapts and returns confidently wrong results. AgentGuard detects the
change and tells a human.

**Phase 2 — working prototype.** Register a REST endpoint, capture a baseline
schema, run a check, and see classified drift. Checks are run manually; there
is no scheduler yet. See `CLAUDE.md` for scope and `docs/product-context.md`
for product context.

**Research:** [I checked the same 200 MCP servers for 12 days](research/mcp-census/report.md),
with the data and code behind it in `research/mcp-census`.

## Setup

1. Run `supabase/schema.sql` in the Supabase dashboard (SQL Editor). The
   Phase 2 section is additive and safe to run on an existing Phase 1 database.
2. In Supabase → Authentication → Providers → Email, turn **off** "Confirm
   email" unless you have configured custom SMTP. The built-in mailer is rate
   limited to a few messages an hour, which makes signup painful otherwise.
3. Copy `.env.example` to `.env.local` and fill it in.
4. Install and run:

```bash
npm install
npm run dev
```

## Try it

- **`/health-check`** — paste any public JSON URL. No signup. Returns
  reachability, latency, status code, schema fingerprint and every detected
  field path.
- **`/blog/agent-tools-change`** — the story of the project.
- **`/signup`** → **`/dashboard`** — create a monitor, run a check to capture
  a baseline, run it again to compare.

### Simulating drift

The dashboard shows a **demo endpoint** unique to your account. Use it to
produce a drift event on demand:

1. Copy the demo URL from the dashboard.
2. Create a monitor of type `rest` pointing at it.
3. **Run check** — the first check stores the baseline.
4. Back on the dashboard, click **Toggle schema**.
5. **Run check** again — the monitor page now shows a `breaking` drift event
   with five path-level changes, including `refund.amount` silently turning
   from a number into a string.

Locally the demo URL is on `localhost`, which the SSRF guard blocks by design.
For local testing set `ALLOW_PRIVATE_NETWORK_FETCH=true` in `.env.local` — it
is ignored in production builds. On a deployed instance no flag is needed.

## Architecture

```
Server Action (user-scoped Supabase client, RLS enforced)
  ├─ lib/ssrf.ts    validate URL, resolve DNS, reject internal addresses,
  │                 re-validate every redirect hop
  ├─ lib/probe.ts   rest: GET JSON | mcp: initialize + tools/list (SDK)
  ├─ lib/schema.ts  JSON -> { "path": "type" } -> sha256 (structure only)
  └─ lib/diff.ts    baseline vs current -> changes[] -> severity
                          ↓
              monitors / checks / drift_events
```

| Change | Severity |
|---|---|
| field added | `info` |
| type change where one side is null or an unpopulated array | `warning` |
| field removed, or a concrete type change | `breaking` |

## Deploy

Deploy to Vercel and set the environment variables from `.env.example` in the
project settings. Do not set `ALLOW_PRIVATE_NETWORK_FETCH` — it has no effect
in production builds by design.
