# Finance final hardening sprint

## Latest handoff — credentials configured, inference paused

22 October: owner reports adding the Token Factory key locally. Live inference
has **not** been run. Owner is waiting for the additional $25 promotional-credit
activation code; application is not redemption or confirmed available balance.
Do not run billable verification until credit activation/balance is confirmed
and the owner renews authorization. Step limits are not a monetary spending cap.
Current Token Factory billing documentation permits automatic card charging for
negative balances/billing thresholds; do not promise a free run or alter billing.

Owner now authorizes committing and pushing this Finance branch only, not a
merge, deployment, database migration or paid inference. Existing remote default
branch has a successful Vercel integration status. `vercel.json` therefore disables
Git deployments specifically for `codex/agentguard-finance`; other branch defaults
are unchanged. No Vercel dashboard settings are changed. Local `.env.local`
remains ignored and is excluded from the commit/push.

The absence-of-credentials findings below describe the earlier audit, not the
latest configuration. Real Nebius behaviour and DB/RLS remain unverified.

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

Phase B–D: added finite tool-only AgentUnderTest adapter and a separate commerce
handler (guided partial-refund scope), using the original harness/evaluator.
Offline custom-agent provenance is explicit, not labelled Nebius/live. No oracle
or mutable state is supplied to the handler; callbacks close after completion or
timeout. This is trusted in-process code, not an untrusted-code sandbox.

Additional verified fixes: mismatched order identity is rejected by the action
boundary; simulator-generated transaction IDs avoid historical ID collisions.
Seeded conversion checks, sequential partial/refundable-balance tests and same-key
concurrent retries pass. The financial policy remains the same supported slice.

`npm run check` now includes typecheck, lint, unit/integration tests, deterministic
controls and production build. First execution: **136 tests / 13 files passed**,
build/typecheck/lint passed, plus **1,620 actual offline case executions** (five
scenarios, two full invocations each, three repeats, 27 fixtures, both sides).
Baseline passes 81/81 per invocation; candidate passes units 60/81, approval
69/81, duplicate 57/81, safe-retry/control 81/81. Semantic outputs matched between
invocations; report UUIDs/timestamps/durations are intentionally not stable.
Trace sequence is included in the final repeatability check. No live-model
determinism or performance claim follows from these results.

Phase F: executable RLS verifier prepared with approved-URL matching, public-key
validation, two account sessions and explicit execution flag. Invoking it without
approval returned BLOCKED, exit 2, before networking. **Real RLS NOT EXECUTED.**
Only empty rows or explicit permission/check errors count as expected denials;
arbitrary network errors cannot be used as passing isolation checks. Synthetic
test records would be retained; no service-role use or automatic cleanup.

Phase E: **3 browser E2E tests passed** on the final Finance UI at desktop
1360×1000 and narrow 390×844. Actual local browser/server flow verified guided
run, saved/reloaded review, JSON/HTML downloads, full corpus/repeats, approval
commit, unsafe duplicate blocked effect and safe replay. Desktop/mobile full-page
screenshots were inspected: readable hierarchy and no horizontal page overflow.
Existing UI retained; no cosmetic redesign. Test server is owned/terminated by
Playwright, live mode disabled and all provider/database credentials blanked.

Further provider review reproduced a sixth failing regression: parseable JSON
with finish reason `length` was classified as a financial fail, not incomplete.
Now only normal `stop` finishes qualify as complete (including smoke). Invalid
catalog JSON/structure is a protocol diagnostic; catalog redirects are refused.
Mock transport tests cover null/malformed catalogs; they are not real API calls.
A swallowed local tool-contract violation remains an application error.

Final automated verification: **142 unit/integration tests in 13 files passed**;
typecheck, lint, production build and 1620-case controls passed. Original MCP,
Compatibility Lab and Finance tests remain. `finance:external` actually ran:
offline baseline pass/candidate fail, 1/2 attempts respectively, one committed
synthetic transaction on each side. No inference metadata is fabricated.

Phase F security: re-ran dependency audits. Production-only audit exit 0, zero
findings. Full audit exit 1: five high dev-tool chain findings (`braces`,
`micromatch`, `fast-glob`, `@next/eslint-plugin-next`, `eslint-config-next`).
Suggested fix downgrades Next ESLint config 16.x to 14.2.35; not applied. Review a
compatible fix or explicitly assess build-input exposure before publication.
No dependency/lockfile changes. Limited selected private-key/provider-token/JWT
scan: **119 source/template/doc files**, zero matching files; reachable local Git
patches also zero selected-pattern matches. This is not comprehensive secret
scanning; ignored artifacts/remote-only refs/unknown formats are outside scope.

Auth/storage/export/review gates were reviewed and existing negative mock tests
retained. Finance uses session-bound clients, not service-role. Report bodies,
owners and reviewers cannot be replaced by action callers. Only fixture data is
sent to the model, not notes/keys. Observable model output may still be arbitrary
text: do not use real customer data, secrets or untrusted external content.
Direct RLS verifier and real app-session export checks are **NOT EXECUTED**.

Final independent review reproduced one additional failing isolation test:
assertion observations still referenced an agent-retained ledger after return.
Assertions, usage and model-response metadata are now copied too, preventing
late retained references from rewriting returned evidence. This regression test
passes together with the existing oracle/lookup/trace isolation checks.

## Release review and adoption limitations

- Independent diff review checked unchanged policy thresholds, equivalent state,
  transaction identity, adapter provenance, fail-closed errors and command docs.
- The adapter's `version` labels are caller assertions, not signed source identity.
  Local handlers are trusted code: timeout cannot preempt synchronous CPU loops or
  prevent arbitrary Node/network access. Tool facade is not a security sandbox.
- Fixed merchant rules/literal expected fixtures are the largest integration
  boundary. Example supports guided partial-refund/retry, not all 27 cases.
  Cancelled orders, expiry/revocation, arbitrary policies and production payments
  remain NOT IMPLEMENTED, intentionally outside scope.
- Canonical hashes are corruption checks, not signatures. Existing v2 hashing is
  key-order stable in this runtime; cross-runtime/locale canonical standards are
  not certified. No new hashing migration or general schema rewrite was needed.
- No CI added: the verified local `npm run check` fulfills the release gate
  without adding new workflows. Browser E2E is documented separately.
- Existing `SUBMISSION_DRAFT.md` and `FINANCE_DEMO_SCRIPT.md` are reused instead
  of duplicate hackathon documents. `DEMO_SCRIPT.md` now points to the current
  2:55 plan and capture procedure, replacing stale Compatibility Lab positioning.
  README/env template/RLS procedure reflect real commands and known limits.
- MIT retained. No real financial/customer data, production DB operations,
  deployment, purchases, paid inference, pushes, merges or PatchProof edits.

## Change manifest and local commits

Starting revision: `7b4b28c` (clean). `8d43de1` saves reproduced ledger/oracle
integrity fixes and initial adversarial tests. `af5d5a9` saves bounded
adapter/tests/release scripts, action and provider-status fixes. The final
documentation commit saves the updated release documents;
use `git log --oneline 7b4b28c..HEAD` for exact IDs without self-referential hashes.

Final browser rerun after the last evidence-copy fix: **3/3 passed** (48.3s
local test-suite wall time, not model latency). Final `npm run check` completed
on the same runtime code: 142/142, all offline controls, typecheck/lint/build.
The final doc commit contains no additional runtime changes. Working tree was
reviewed for unrelated files; only the listed AgentGuard paths were changed.

Runtime: `lib/finance/{environment,evaluator,harness,types,nebius,agent-under-test}.ts`.
Tests: `tests/finance-{adversarial,adapter,model,provider}.test.ts`.
Examples/scripts: `demo/finance-external-{agent,demo}.ts`,
`scripts/finance-{offline-check,rls-check}.ts`, `package.json`.
Docs/templates: `.env.example`, `README.md`, this file,
`FINANCE_RLS_VERIFICATION.md`, `FINANCE_DEPLOYMENT_CHECKLIST.md`,
`SUBMISSION_DRAFT.md`, `DEMO_SCRIPT.md`. Original 27 fixtures and UI unchanged.

## Remaining before 30 October — NO-GO for submission/publication

| Area                                             | Status                                   | Required next action                                                                                                                    |
| ------------------------------------------------ | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Offline rules/evidence, adapter and browser flow | VERIFIED                                 | Re-run checks on exact publication revision                                                                                             |
| Real NVIDIA/Nebius inference                     | BLOCKED                                  | Owner supplies local key/opt-in and spending authorization; one bounded control; inspect/persist genuine provenance and feedback        |
| RLS verifier implementation                      | IMPLEMENTED BUT NOT VERIFIED against DB  | Approve isolated project/schema/accounts, execute script; do manual A/B/anonymous server-action/export checks too                       |
| Dependency/secret release review                 | BLOCKED for publication decision         | Resolve/assess five dev-tool findings; run maintained secret scanner on release revision                                                |
| Hosted demo/judge access                         | NOT IMPLEMENTED                          | Approve target/access and retention; verify test storage first; production live remains disabled                                        |
| Public source/video/Devpost                      | BLOCKED on approval and runtime evidence | Approve push (check auto-deploy hooks), deployment and upload; record actual <3-minute operation; finalize links/disclosure/team fields |

No runtime feedback, live model behaviour, provider latency/cost, real RLS
isolation, hosted judge access or completed public submission is claimed.
