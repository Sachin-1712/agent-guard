# Finance final hardening sprint

Starting point: clean `codex/agentguard-finance` at `7b4b28c`, 22 October 2026.
Previous task changed only release tests/docs; runtime Finance code is retained.
This is a local engineering sprint, not authorization to deploy, publish, migrate
databases, spend API credits or touch PatchProof.

## Prioritized audit backlog

1. **P1 evaluator integrity:** reproduce whether unchanged aggregate balance and
   refund count can hide mutated historical records or mis-scoped new transactions.
2. **P1 isolation:** reproduce mutable lookup/trace references and per-case fixture
   mutation; prevent changes leaking to the oracle, later runs or saved results.
3. **P1 adoption/provenance:** the existing low-level FinanceAgent accepts a full
   environment and every injected agent is labelled live. Provide a small typed,
   tool-only adapter/example without duplicating the evaluator or mislabelling it.
4. **P1 security verification:** actual RLS blocked; prepare an executable,
   explicit-opt-in A/B verifier using only test sessions, not a service role.
5. **P2 release reliability:** deterministic repeated controls and a non-billable
   release command; preserve browser E2E as a separate Chrome requirement.
6. **P2 dependencies/docs/judge:** inspect dev-only advisories without forced
   downgrades, perform browser audit, consolidate existing submission/demo docs.

## Boundaries and current blockers

Local configuration probe: no Nebius key, live opt-in or Supabase URL. No paid
calls or database connections attempted. Actual Nebius/RLS remain BLOCKED.
Cancelled orders, approval expiry/revocation and arbitrary merchant policy DSLs
are not supported; do not invent those capabilities for this sprint.

## Evidence log

Phase A: five adversarial tests were executed against the starting implementation;
all five failed as expected. Aggregate-only checks accepted rewritten historical
request IDs, mis-scoped new transactions and duplicated transaction IDs. Lookup
and fixture references also allowed state/oracle mutation.

Fixed: append-only history/read-only record checks, unique scoped transactions
matched to accepted action evidence, strict structured answers, copied tool input
and output, independent oracle fixture and snapshotted returned evidence. No
financial threshold/currency policy changed. Evaluator version is now v3; 15
assertions. `npm test`: **124 passed in 12 files** after these changes. The
original 27 fixture IDs and all prior tests remain.

Further phases in progress: typed external-agent example, executable RLS verifier,
repeatability/release command, browser and final documentation review.
