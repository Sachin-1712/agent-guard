# AgentGuard

Schema-drift monitoring for the MCP servers and REST APIs that AI agents
depend on. Currently in **Phase 1 — validation only**: a landing page with a
fake-door pricing test. See `CLAUDE.md` for scope and `docs/product-context.md`
for the full product context.

## Setup

1. Create the waitlist table: run `supabase/schema.sql` in the Supabase
   dashboard (SQL Editor).
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL` and
   `SUPABASE_SERVICE_ROLE_KEY` (Project Settings → API). Both are server-only.
3. Install and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Deploy

Deploy to Vercel and set the same two environment variables in the project
settings. Without them, waitlist submissions fail with a generic error and the
reason is logged server-side.
