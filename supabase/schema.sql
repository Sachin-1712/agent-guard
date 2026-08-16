-- AgentGuard database schema. Run in the Supabase dashboard (SQL Editor).
-- Phase 1 (waitlist) is already applied if you ran this file before; the
-- Phase 2 section below is additive and safe to run on its own.

-- ---------------------------------------------------------------------------
-- PHASE 1 — waitlist
-- ---------------------------------------------------------------------------

create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  tier_clicked text check (tier_clicked in ('free', 'pro', 'team')),
  created_at timestamptz not null default now()
);

-- tier_clicked is null when the signup came from the hero form rather than
-- a pricing button. Duplicate emails are handled app-side with an upsert on
-- the email unique constraint: a later pricing click updates tier_clicked,
-- created_at keeps its original value.

-- Lock the table down: RLS enabled with no policies means anon/authenticated
-- roles can do nothing. Only the service-role key (used in the server
-- action) can read or write.
alter table public.waitlist enable row level security;

-- ---------------------------------------------------------------------------
-- PHASE 2 — monitors, checks, drift events, demo endpoint
--
-- Unlike waitlist, these tables are read and written with the signed-in
-- user's session, so every table carries RLS policies scoped to auth.uid().
-- Row isolation is enforced by Postgres, not by application code.
-- ---------------------------------------------------------------------------

create table public.monitors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  type text not null check (type in ('rest', 'mcp')),
  url text not null,
  -- Stored and displayed, but nothing acts on it yet: scheduled checks are
  -- Phase 3. Checks are run manually from the dashboard.
  check_interval_seconds integer not null default 3600
    check (check_interval_seconds in (300, 900, 3600, 21600, 86400)),
  baseline_schema jsonb,
  baseline_hash text,
  baseline_captured_at timestamptz,
  last_status text check (last_status in ('success', 'error')),
  last_checked_at timestamptz,
  created_at timestamptz not null default now()
);

create index monitors_user_id_idx on public.monitors (user_id, created_at desc);

alter table public.monitors enable row level security;

create policy "Users read their own monitors"
  on public.monitors for select using (auth.uid() = user_id);
create policy "Users create their own monitors"
  on public.monitors for insert with check (auth.uid() = user_id);
create policy "Users update their own monitors"
  on public.monitors for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "Users delete their own monitors"
  on public.monitors for delete using (auth.uid() = user_id);

-- One row per check run, successful or not. schema/schema_hash are null when
-- the fetch failed or the body was not JSON.
create table public.checks (
  id uuid primary key default gen_random_uuid(),
  monitor_id uuid not null references public.monitors (id) on delete cascade,
  status text not null check (status in ('success', 'error')),
  http_status integer,
  latency_ms integer,
  schema_hash text,
  schema jsonb,
  field_count integer,
  error text,
  created_at timestamptz not null default now()
);

create index checks_monitor_id_idx on public.checks (monitor_id, created_at desc);

alter table public.checks enable row level security;

create policy "Users read checks for their monitors"
  on public.checks for select using (
    exists (
      select 1 from public.monitors m
      where m.id = checks.monitor_id and m.user_id = auth.uid()
    )
  );
create policy "Users create checks for their monitors"
  on public.checks for insert with check (
    exists (
      select 1 from public.monitors m
      where m.id = checks.monitor_id and m.user_id = auth.uid()
    )
  );

-- One row per check that found changes. `changes` holds the full array of
-- path-level changes; severity is the worst severity within that array.
create table public.drift_events (
  id uuid primary key default gen_random_uuid(),
  monitor_id uuid not null references public.monitors (id) on delete cascade,
  check_id uuid not null references public.checks (id) on delete cascade,
  severity text not null check (severity in ('info', 'warning', 'breaking')),
  changes jsonb not null,
  detected_at timestamptz not null default now()
);

create index drift_events_monitor_id_idx
  on public.drift_events (monitor_id, detected_at desc);

alter table public.drift_events enable row level security;

create policy "Users read drift events for their monitors"
  on public.drift_events for select using (
    exists (
      select 1 from public.monitors m
      where m.id = drift_events.monitor_id and m.user_id = auth.uid()
    )
  );
create policy "Users create drift events for their monitors"
  on public.drift_events for insert with check (
    exists (
      select 1 from public.monitors m
      where m.id = drift_events.monitor_id and m.user_id = auth.uid()
    )
  );

-- Demo endpoint: each user gets one, and its id is the public URL segment at
-- /api/demo/<id>. Toggling `variant` changes the JSON shape that endpoint
-- serves, so a second check produces a real, visible drift event.
create table public.demo_endpoints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  variant text not null default 'v1' check (variant in ('v1', 'v2')),
  created_at timestamptz not null default now()
);

alter table public.demo_endpoints enable row level security;

create policy "Users read their own demo endpoint"
  on public.demo_endpoints for select using (auth.uid() = user_id);
create policy "Users create their own demo endpoint"
  on public.demo_endpoints for insert with check (auth.uid() = user_id);
create policy "Users update their own demo endpoint"
  on public.demo_endpoints for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
