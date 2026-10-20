-- ADDITIVE, OPT-IN migration. Review and apply to a test database only.
-- Never use the service-role key for Finance queries. Existing app tables unchanged.
create table if not exists public.finance_reports (
  id uuid primary key,
  owner_id uuid not null references auth.users(id),
  report jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.finance_reports enable row level security;
create policy "Finance owners read reports" on public.finance_reports for select using (auth.uid() = owner_id);
create policy "Finance owners insert reports" on public.finance_reports for insert with check (auth.uid() = owner_id);
-- No update policy: report bodies remain immutable to session-scoped clients.
create table if not exists public.finance_reviews (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.finance_reports(id),
  owner_id uuid not null references auth.users(id),
  timestamp timestamptz not null default now(),
  reviewer text not null check (reviewer = 'Account ' || owner_id::text),
  disposition text not null check (disposition in ('investigate','needs_changes','accepted_risk')),
  notes text not null check (char_length(notes) between 4 and 4000)
);
alter table public.finance_reviews enable row level security;
create policy "Finance owners read reviews" on public.finance_reviews for select using (auth.uid() = owner_id);
create policy "Finance owners append reviews" on public.finance_reviews for insert with check (
  auth.uid() = owner_id and exists (select 1 from public.finance_reports r where r.id = report_id and r.owner_id = auth.uid())
);
-- No update/delete policies: dispositions are append-only history, not verdict edits.
create index if not exists finance_reports_owner_idx on public.finance_reports(owner_id, created_at desc);
create index if not exists finance_reviews_report_idx on public.finance_reviews(report_id, timestamp);
