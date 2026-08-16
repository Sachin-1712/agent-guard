-- AgentGuard Phase 1: waitlist table.
-- Run this in the Supabase dashboard (SQL Editor).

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
