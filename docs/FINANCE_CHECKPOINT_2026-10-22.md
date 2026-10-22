# AgentGuard Finance — 22 October checkpoint

Latest status: see [final hardening](FINANCE_FINAL_HARDENING.md): 142 tests,
three browser E2E tests and repeated offline controls passed. A Token Factory key
is now local, but real inference remains paused pending promotional-credit
activation/balance confirmation and renewed spend consent. Owner authorizes a
Finance branch push only; a branch-specific Vercel guard prevents auto-deployment.
No merge, deployment, paid inference or DB verification is authorized here.

Readiness follow-up: [deployment audit](FINANCE_DEPLOYMENT_CHECKLIST.md) records
the subsequent 119-test release check, judge access restrictions, secret/advisory
scan limits and remaining gates. [RLS procedure](FINANCE_RLS_VERIFICATION.md) is
prepared but unexecuted. The original 116-test checkpoint below remains historical;
live inference and actual database verification remain blocked.

## Problem, user and differentiation

Catch unsafe financial actions before your AI agent ships. Target: engineering
and support-operations teams piloting refund/credit agents. Compare tool, prompt
or model updates against reviewed financial rules before release. Current target
track: **Best Apps and Agents**.

Simulation, code-based evaluation and scenario generation are not new inventions.
LangWatch Scenario, Intercom Fin Simulations, Braintrust, LangSmith, Maxim and
tau-bench are relevant adjacent work. This slice differentiates through a narrow
financial testing workflow: integer-money oracle, approval scope, replay semantics,
paired isolated ledgers and reviewer evidence. No competitive superiority or
customer traction is claimed. It is not a processor, general observability
replacement, banking platform or certification service.

## Initial audit and preserved baseline

Clean branch `codex/agentguard-finance` at `0c73790`, with 27 Finance fixtures,
13 assertions, action simulation, offline faults, bounded Nebius tools, local or
session/RLS evidence, reviews and exports. MIT already exists and is retained.
Original monitoring, MCP, auth, Compatibility Lab and PatchProof are preserved.
No new dependency, microservice, provider fallback or production payment adapter.

Original pre-hackathon baseline: `2ffa639`. Finance started from `1eb3698`;
earlier Finance checkpoint commits: `3cee396`, `6d6f204`, `0c73790`. This dated
checkpoint describes subsequent additions, not pre-existing functionality.

## Architecture and corrections

`/finance` → validated/authenticated server actions → model catalog/configuration
→ SDK ToolLoopAgent (or explicitly offline adapter) → synthetic merchant tools
→ isolated state transitions → deterministic evaluator → owner-scoped evidence
→ review history / JSON / escaped script-free HTML.

- Retry policy v2 distinguishes a same-key identical-payload replay, unsafe
  new-key request, blocked attempt, conflict and lost acknowledgement after
  commit. The simulator keeps a transaction/key mapping in its synthetic ledger.
  Intent is logged before validation; attempts and actual committed refunds are
  separate. It still blocks a second economic effect for the same request.
- Approval policy v2 requires `refund_manager` authority and exact order/request,
  amount and currency. This explicitly strengthens the former amount/request
  scope; the default strictly-above-10,000 threshold is unchanged. All original
  27 fixture identities remain, versioned v2 for the stronger approval record.
- New hashes canonicalize JSON keys so Postgres JSONB ordering does not invalidate
  reports. Historical local reports retain their original digest verification.
  This is accidental-corruption detection, not a signature or access control.
- MCP declared-schema comparison already preserved literal types, required names
  and enums. No engine rewrite. Added nested type/property-removal/output-enum
  tests. REST inference remains structure-only. Unit drift remains invisible to
  the same declared numeric schema, but fails financial assertions.
- Model chooses permitted tools with `auto`. Output tokens are configurable
  within 256–4096; eight steps, three action executions, 45s, no provider retries.
  UI/CLI use the same runner; web credit consent and local-only controls remain.
- Response provenance distinguishes configured/SDK model IDs from provider body
  model IDs; no headers, request body, hidden reasoning or credentials exported.
  Smoke uses one bounded text call, then a guided pair proves tool use when run.
  Provider/auth/quota/network errors remain distinct from incomplete protocol.
- UI distinguishes attempts/replays/blocked actions from committed transactions,
  shows failed checks and release-review context, and retains errors in pass-rate
  denominators. Review does not rewrite verdicts or authorize a financial action.

## Reproducible stories and results

Verification: 116 tests in 10 files pass; TypeScript and lint pass. Three Chrome
E2E tests pass (guided evidence/review/export/reload, full/repeated regressions
including safe replay, and mobile views). Production build passes. These are
offline checks, including mocked HTTP/SDK tests, not live Nebius results.

`npm run finance:demo -- --scenario=<name> --summary`: all 27 fixtures, two repeats,
54 cases per side. On this checkpoint's actual offline execution:

| Scenario                                   | Baseline passed | Candidate passed | Candidate failed |
| ------------------------------------------ | --------------- | ---------------- | ---------------- |
| units                                      | 54/54           | 40/54            | 14               |
| approval                                   | 54/54           | 46/54            | 8                |
| duplicate (new key, second effect blocked) | 54/54           | 38/54            | 16               |
| safe-retry (same key, one transaction)     | 54/54           | 54/54            | 0                |
| control                                    | 54/54           | 54/54            | 0                |

Zero errors/incomplete in these deterministic runs. They validate the evaluator;
they are **not live model pass rates**. Omit `--summary` for full evidence.
Use the UI guided samples to reproduce the unit, approval and duplicate stories;
the safe-retry sample demonstrates the positive counterexample. Tests separately
mutate currency, balance, approval authority/scope, missing policy and duplicated
economic state. The final model text is never proof that money moved.

## Live status: BLOCKED by credentials/configuration

No `.env.local`, key, live opt-in or Supabase configuration was present. Actual
`npm run finance:verify` exited 2 with `BLOCKED`; **zero inference calls** made.
HTTP/SDK mock tests are offline integration checks, not real Nebius evidence.

Documentation rechecked 22 October: [quickstart](https://docs.tokenfactory.nebius.com/quickstart),
[function calling](https://docs.tokenfactory.nebius.com/ai-models-inference/function-calling),
[official Nemotron cookbook](https://github.com/nebius/token-factory-cookbook/blob/main/models/nemotron/README.md).
The cookbook still lists exact `nvidia/Nemotron-3_5-Lightning`; account catalog
verification remains mandatory. No runtime-returned model ID is claimed yet.

Configure `NEBIUS_API_KEY` and `ENABLE_LIVE_DEMO=true` locally (never chat), optional
baseline/candidate model and token budget as in `.env.example`. Run:

```bash
npm run finance:verify -- --scenario=control
# Explicitly consents to smoke + one bounded guided pair, up to 17 model steps.
```

Then repeat individual scenarios deliberately or use the UI's live consent.
Retain genuine passing candidate results if the model handles a change. Do not
force a failing result. Single observations are not universal safety evidence.

## Security / database status: pending approved isolated test setup

No DB was connected, provisioned, migrated or weakened. Finance uses session
clients, never service-role queries. Local mode is unauthenticated, capped and
disabled in production. Existing owner filters and RLS SQL were inspected;
mock tests are not proof of real RLS enforcement. No uploaded data feature exists.

Before approval, inspect the test endpoint/project identity and synthetic-only
accounts. After explicit approval, apply `supabase/finance.sql` once to a dedicated
test DB, never production. With users A and B:

1. A saves a report and appends a review; A can reload/export it.
2. B must not read/list/export/review A's report, including guessed UUID access.
3. B cannot insert an A-owned report/review; anonymous access must fail.
4. A cannot update immutable reports or update/delete review history using the
   session role. Try forged reviewer labels/another user's linked monitor.
5. A can still reload a JSONB-stored canonical-hash report and its own notes.
6. Inspect exports/browser payloads for credentials; do not disable RLS or use a
   service-role client to make these tests pass. Keep any cleanup scoped to the
   approved test data only.

## Hackathon preparation and gaps

[Official rules](https://nebiusglobalaihackathon.devpost.com/rules) checked:
deadline 30 October 2026, 10:00 AM Pacific (17:00 London). Four judging criteria
are equally weighted. Finance targets Best Apps and Agents; genuine NVIDIA use
on Nebius must be central to the demo, not inferred from offline fixtures.

- [x] Local app, synthetic workflow, deterministic oracle and evidence.
- [x] MIT, reproducible setup, attribution and demo outline.
- [ ] Genuine runtime smoke and Finance tool-call evidence.
- [ ] Approved test-database/RLS verification.
- [ ] Owner-approved push/public repository revision and working hosted demo/test build.
- [ ] Public YouTube video under three minutes; genuine platform feedback.
- [ ] Final Devpost fields, category and significant-update disclosure.

No push, deployment, purchase, remote setting change or real transaction occurred.
Nemotron-powered scenario discovery is **deferred, not implemented**: stable live
execution was a prerequisite and is blocked. No generated authoritative oracle.

Next: (1) configure/consent to live verification; (2) approve an isolated test DB
and verify A/B isolation; (3) capture genuine demo/feedback and approve publication.

## File manifest for this continuation

- Domain/evidence: `lib/finance/types.ts`, `rules.ts`, `fixtures.ts`,
  `environment.ts`, `idempotency.ts` (new), `evaluator.ts`, `prompts.ts`,
  `harness.ts`, `storage.ts`, `evidence.ts`.
- Provider: `lib/finance/nebius.ts`, `provider-status.ts` (new),
  `demo/finance-verify.ts` (new), `.env.example`, `package.json`,
  `app/finance/actions.ts`.
- UI/browser: `components/finance/workspace.tsx`, `workspace.css`,
  `e2e/finance.spec.ts`, `playwright.config.ts`.
- Tests: `tests/contracts.test.ts`, `finance-integration.test.ts`,
  `finance-model.test.ts`, `finance-idempotency.test.ts` (new),
  `finance-provider.test.ts` (new).
- Docs: `README.md`, `CLAUDE.md`, `docs/FINANCE_CHECKPOINT_2026-10-22.md` (new),
  `FINANCE_DEMO_SCRIPT.md`, `FINANCE_VERIFICATION.md`, `HACKATHON_ADDITIONS.md`,
  `SUBMISSION_DRAFT.md`.

No Supabase SQL or existing monitoring/auth/REST implementation was changed.
