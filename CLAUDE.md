@AGENTS.md

# AgentGuard

Continuous drift and reliability monitoring for the MCP servers and third-party
APIs that AI agents depend on. When a tool's schema changes shape, the agent
doesn't crash — it silently adapts and returns confidently wrong results.
AgentGuard detects the change and alerts a human.

**Buyer:** platform / AI engineers running agents in production.
**Positioning:** "Your agent won't tell you when its tools change. We will."

See `docs/product-context.md` for the full product context.

## Stack

- Next.js (App Router) + TypeScript
- Supabase (Postgres + Auth)
- Vercel for hosting; Vercel Cron for scheduled checks
- Stripe or Lemon Squeezy for billing (NOT in current phase)
- Tailwind for styling

## Current phase: PHASE 2 — WORKING PROTOTYPE

Phase 1 was a landing page with a fake-door waitlist and pricing. Both were
removed on 2026-12-26, when the project became a portfolio piece built around
the MCP census (`research/mcp-census`). Phase 2 is a working demo: authenticated users register REST
dependencies, AgentGuard learns a baseline schema and diffs later checks
against it. Checks are run manually — there is no scheduler yet.

### In scope for Phase 2

- Landing page and blog post (no waitlist, no pricing)
- Supabase Auth (email + password) and a logged-in dashboard
- Monitors with name, type (`rest` / `mcp`), URL and check interval
- Full REST JSON monitoring: fetch, normalize, fingerprint, baseline, diff
- MCP monitoring via the official SDK — **experimental**
- Manual "Run check", drift events classified info / warning / breaking
- Monitor status, latest schema hash, check history and drift timeline
- Public `/health-check` page (no auth) for a one-shot probe
- A per-user demo endpoint whose schema can be toggled to produce drift
- SSRF protection on every fetch of a user-supplied URL

### Explicitly OUT of scope — do not build these yet

- Scheduled checks: cron jobs, Vercel Cron, background workers
  (`check_interval_seconds` is stored and displayed, but nothing acts on it)
- API routes for the product API (`/v1/monitors` etc.)
- API key generation
- Stripe / billing / usage metering
- Teams, org accounts, or seat management
- Slack, PagerDuty, email or webhook alert delivery
- SDKs, CLI, or GitHub Action
- Admin dashboard
- Multi-sample baselines and value-level (as opposed to structural) diffing

If a task seems to require something on this list, stop and ask instead of
building it.

## Architecture notes

- **Two Supabase clients, deliberately.** `lib/supabase.ts` uses the
  service-role key and is limited to the public demo endpoint lookup. Everything user-facing goes through `lib/supabase/server.ts`
  (or `client.ts`), which carries the user's session so RLS is the isolation
  boundary. Never widen the service-role client's usage to dashboard queries.
- **Next.js 16 renamed middleware to `proxy.ts`** (nodejs runtime, no edge).
  It only refreshes the Supabase session; the auth gate is
  `supabase.auth.getUser()` in `app/dashboard/layout.tsx`. Do not treat proxy
  as an authorization boundary.
- **Fingerprints hash structure, never values** (`lib/schema.ts`). This is what
  stops ordinary data churn from registering as drift. Do not add values to
  the hash.
- **Every fetch of a user-supplied URL goes through `safeFetch`**
  (`lib/ssrf.ts`) — including MCP, which gets it injected into the SDK
  transport. Never call bare `fetch` on a user-supplied URL.

## Conventions

- TypeScript strict mode; no `any`
- Server Components by default; `"use client"` only where interactivity is needed
- Environment variables in `.env.local`, never committed
- Supabase service-role key is server-only, never exposed to the client
- Small, reviewable commits with conventional-commit messages
- Prefer plain functions over abstractions until there are three call sites

## Working agreement

- Make a plan before writing code for anything structural
- Do not add dependencies without saying why
- Do not scaffold files "for later" — build only what the current task needs
