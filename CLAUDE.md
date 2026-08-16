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

## Current phase: PHASE 1 — VALIDATION ONLY

The only goal right now is a landing page with a fake-door pricing test.
We are measuring whether anyone wants this before building the product.

### In scope for Phase 1

- Marketing landing page (single route)
- Email waitlist capture writing to Supabase
- Pricing section where the paid tier opens a waitlist modal (fake door)
- Basic analytics event on pricing-button click

### Explicitly OUT of scope — do not build these yet

- Any monitoring poller or cron job
- Schema diff engine
- Dashboard, monitors list, or drift timeline
- API routes for the product API (`/v1/monitors` etc.)
- API key generation or auth beyond the waitlist form
- Stripe / billing / usage metering
- Slack or PagerDuty integrations
- SDKs, CLI, or GitHub Action
- Admin dashboard

If a task seems to require something on this list, stop and ask instead of
building it.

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
