# AgentGuard Finance — bounded plan and attribution

Starting point: `1eb3698` on 20 October 2026, clean tree. Work is on
`codex/agentguard-finance`, derived from the existing compatibility branch.
Original application and earlier hackathon work remain intact. MIT already exists.

1. Add a fictional merchant (Northstar Goods), integer-minor-unit financial
   rules, isolated ledgers, versioned approval policy and 27 hand-authored fixtures.
   Verify the reference rules against literal fixture expectations; introduce
   deliberate faulty adapters only as clearly labelled evaluator controls.
2. Add unit-change, approval and duplicate-attempt scenarios; an independent
   deterministic evaluator; repeatable baseline/candidate state; observable
   traces and honest API-error/incomplete/application-error outcomes.
3. Reuse the existing bounded AI SDK/Nebius integration, verifying model docs
   and tool capabilities first. Live runs use observed results, never forced
   failure labels. Without a local key, explicitly defer live verification.
4. Add `/finance`: guided sample, full offline suite, case inspection, reviewer
   dispositions/notes and JSON/escaped-HTML reports. Persist local synthetic
   evidence without accounts; reuse session-scoped Supabase/RLS when configured.
   Supply additive SQL but do not apply it to any database.
5. Reuse literal MCP comparison unchanged, except a focused regression fix if
   required. Link existing monitor drift events to an explicit Finance regression
   action. Never automatically spend model credits on a monitoring event.
6. Unit/integration tests, a repeatable browser end-to-end test, lint/build,
   attribution, README, three-minute script and factual platform feedback.

No live payments, purchases, production migrations, deployment or publication.
This is test evidence for synthetic cases, not financial/compliance certification.
Default approval threshold: 10,000 minor units, strictly greater-than; currencies
USD/EUR/GBP only, all with two decimal places. Reviewer disposition does not
override assertions or authorize simulated/real refunds.

## Reused vs new

Already present: manual REST/MCP monitoring, authentication/RLS, guarded probes,
literal MCP comparator, `/compatibility`, three read-only refund cases, SDK
provider setup, MIT licensing and 42 tests. Finance adds a stateful simulated
action workflow, financial/approval/idempotency assertions, 27-fixture corpus,
three Finance fault scenarios, durable review evidence and a Finance UI.

The former MCP defect inferred JavaScript types of JSON Schema literals and
could miss `number` → `string`, required-name and enum changes. It was fixed in
the preceding extension. This work retains that comparator and its limitations;
Finance behavioural checks are separate from structural fingerprints.
