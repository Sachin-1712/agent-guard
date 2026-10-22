# Finance verification

## Current checkpoint: 22 October 2026

See [dated verification and readiness](FINANCE_CHECKPOINT_2026-10-22.md) for the
current retry/approval policies, canonical evidence hash, smoke command, offline
counts and remaining live/database blockers. The 20 October results below are
historical. E2E now uses port 3003; stop this checkout's other Next server first.
Safe same-key retries pass; only unsafe retries/conflicts fail that assertion.

Local implementation, 20 October 2026. No payment services exist in this slice.

Verified locally: **89 tests across 8 files**, TypeScript, ESLint, default
Turbopack production build, and **3 Chrome E2E tests** pass. Desktop and 390px
mobile screenshots were visually inspected. All browser assertions use offline
synthetic execution; the owned test server is stopped after the run.

## Flow

The user chooses a change → server validates bounded inputs → each side/repeat
clones the same initial ledger → agent uses synthetic tools → code checks
literal expectations → immutable report is saved → append-only review and
owner-scoped JSON/HTML export load that stored report.

- 27 fixtures cover passing partial/remaining refunds, USD/EUR/GBP, threshold
  boundaries, approval states/scoping, prior refunds, over-refund, missing and
  contradictory records, zero/negative/fractional/unsafe amounts.
- Tests validate baseline outcomes, faulty unit/approval/retry controls, a passing
  unchanged control, equivalent starting hashes and repeated-run isolation.
- Mutant outputs test approval forgery, wrong currency and duplicate effects.
- SDK mock tests exercise actual tool calls, a correctly handled unit change,
  sanitized provider errors and incomplete output. They are not live inference.
- Integration checks cover persisted evidence/reviews, HTML escaping, report
  integrity, traversal rejection, configured threshold metadata and monitor
  ownership rejection.
- Browser E2E covers guided → saved report → notes → JSON/HTML → reload,
  full 27-case suite with repeats, approval/duplicate evidence, and mobile tabs.

Run `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, and
`npm run test:e2e`. The E2E server forces credentials empty, disables live mode
and uses localhost only. It does not reuse another server. Chrome launches with
an isolated temporary profile. Generated reports/traces are ignored by Git.

## Deliberate limitations and remaining checks

- No locally configured Nebius key: no live inference, runtime latency, pricing
  or model-quality claims. Configure locally and explicitly consent to a guided
  pair; retain genuine exported output even if candidate passes. Catalog failure
  is a setup/API issue, never a fabricated behavioural result.
- Additive Supabase SQL is prepared, not applied. Real authenticated database
  and RLS verification remains pending approved test-database setup. Local
  evidence is unauthenticated and disabled in production.
- Strict expected machine codes/JSON are this reference-agent contract, not a
  universal evaluation method. Three currencies/two decimals only. Reviewed
  fixture expectations must be re-reviewed when business policy changes.
- Structural fingerprints are separate signals. Monitor-linked synthetic tests
  do not replay arbitrary external tool implementations. No automatic scheduler
  or paid regression trigger was added.
- The digest is not a signature or regulatory attestation. Local filesystem
  owners can alter files; reviewer labels are not identity proof in local mode.
- Live mode is intentionally one guided pair; broad live sampling requires an
  explicit future spend-control decision. Repeats are available offline.

## Verification environment notes

The desktop sandbox initially blocked local MCP sockets and Chrome. Network
permission restored local MCP tests; isolated Chrome E2E required an approved
unsandboxed test launch. Next dev's FSEvent/Turbopack watcher failed in the
sandbox; the test server uses webpack and Watchpack polling. These are local
environment observations, not Nebius platform feedback.
