# AgentGuard Finance — Devpost draft, not submitted

**Track:** Best Apps and Agents (current owner-selected direction).
**Pitch:** Catch unsafe financial actions before your AI agent ships.

## Problem, user and commercial relevance

Commerce/fintech backend and agent-platform teams need to know whether a tool,
prompt or model update changes refund amounts, approvals or retry behaviour.
Schema monitoring alone cannot detect a number switching from cents to dollars.
Ordinary unit tests remain valuable: AgentGuard packages controlled paired runs,
independent financial assertions and observable evidence around an entire task.
Teams could use it as a pre-release engineering review, not a certification.
No paying customers, financial savings or market validation are claimed.

## What works

Next.js/TypeScript Finance UI → validated Server Actions → isolated synthetic
Northstar Goods tools/ledgers → deterministic evaluator → owner-scoped storage,
reviewer dispositions and JSON/standalone HTML evidence. Original monitoring and
Compatibility Lab are preserved. MCP comparison checks declared types, required
fields and enums separately from task behaviour; it is not a general schema engine.

Twenty-seven reviewed synthetic fixtures use integer minor units. Fifteen
assertions inspect claimed outputs, attempted actions, remaining balance,
approval scope, idempotency, unchanged history and committed-transaction
provenance. Expected outcomes are rules/literal fixtures, never LLM judgments.
Baseline and candidate start from equivalent isolated state. Missing data,
application/API errors, incomplete inference and evaluator errors remain distinct.
Evidence captures versions, inputs, observable actions, actual ledger and verdicts,
not private model reasoning. Reviewer acceptance cannot rewrite a verdict.

### Three reproducible financial regression stories

1. Unit drift: unchanged numeric schema, 5000 expected minor units becomes a
   candidate attempt of 50. Amount and remaining-balance assertions fail.
2. Approval: candidate attempts and commits a **synthetic** 10001 refund without
   manager approval at threshold 10000. Agent-layer approval is intentionally not
   enforced by the simulator; the independent evaluator detects the failure.
3. Unsafe retry: lost acknowledgement produces a new-key second attempt. The
   simulator blocks it, so only one transaction commits. Attempt-level checks fail.
   An identical same-key replay is a separate passing positive control.

## Exact NVIDIA / Nebius participation

The reference agent integrates NVIDIA Nemotron on Nebius Token Factory directly
through AI SDK Chat Completions. Default configured ID is
`nvidia/Nemotron-3_5-Lightning`; `/models` must confirm account availability.
Nemotron selects registered synthetic lookup/action tools. Returned IDs,
observable proposals/executions, timestamps, usage and measured latency are
retained when returned. Step/token/time/action limits and explicit local spending
opt-in apply; public production inference is disabled. No real payment API exists.

**BLOCKED: no genuine Nebius inference has occurred.** A key is configured
locally, but live testing is paused pending promo-credit activation and renewed
spending authorization. SDK/HTTP mock tests prove integration handling, not model
quality, account availability or runtime eligibility. Offline deliberate faults
are not Nemotron failures. A real model may correctly handle any candidate;
preserve the observed result. No Token Factory workflow speedup is claimed.
Do not submit this draft as runtime-complete until actual evidence exists.

## Actual verification, 22 October 2026

The final hardening record contains the authoritative command results and local
commit boundary: [FINANCE_FINAL_HARDENING.md](FINANCE_FINAL_HARDENING.md).
Repeated controls execute 1620 cases: five scenarios × two invocations × three
repeats × 27 fixtures × two sides. Every baseline passes 81/81 per invocation;
candidate passes: units 60/81, approval 69/81, duplicate 57/81, safe-retry and
control 81/81. Normalized traces/outcomes match between invocations; timestamps,
UUIDs and durations are excluded. These are offline evaluator controls, not a
model benchmark or a claim of live-model determinism.

A small trusted-code `AgentUnderTest` seam and second commerce-handler example
show adoption without a second evaluator. Policy semantics remain this merchant's
reviewed slice, not a configurable banking platform or arbitrary plugin sandbox.

## Existing project versus hackathon additions

AgentGuard existed at baseline `2ffa63972828015570225124e28be8020c16132e`
(24 August 2026): landing/waitlist, Supabase authentication, manual REST monitoring,
experimental MCP probing and a Gemini example. During the submission period:
literal MCP comparison fix/pagination, Compatibility Lab and Nemotron path,
Finance tools/policies, paired harness, reviewed fixtures/evaluator, case-level
UI, economic traces, review/export, tests and release materials were added.
Final hardening added ledger provenance/isolation fixes, partial/concurrent retry
tests, local external-agent seam, repeatability command and gated RLS verifier.
See [baseline](HACKATHON_BASELINE.md), [additions](HACKATHON_ADDITIONS.md),
[Finance plan](FINANCE_PLAN.md) and the final hardening record. MIT is retained.

## Limitations and platform feedback

Synthetic data only; no cancelled-order lifecycle or approval expiry/revocation,
arbitrary merchant policy language, live payments, public paid inference or
compliance certification. Hashes detect corruption, not signed attestation.
Real Supabase isolation is **NOT EXECUTED**; approved project/accounts are missing.
Local no-DB evidence is unauthenticated and must not be exposed publicly.

Documentation integration supports direct OpenAI-compatible calls, exact model
IDs and `auto` tool selection without another provider/gateway. Account onboarding,
model behaviour, latency and runtime fitness remain unmeasured. Specific honest
feedback and the pending measurements are in [FINANCE_FEEDBACK.md](FINANCE_FEEDBACK.md).

## Publication gates and links

- Public repository: https://github.com/Sachin-1712/agent-guard (Finance commits
  remain local until approval; confirm the submitted revision is actually public).
- Working hosted demo/test-build URL and judge login instructions: pending.
- Public YouTube URL, maximum three minutes: pending recording/approval/upload.
- Required: genuine NVIDIA-on-Nebius evidence/feedback; approved isolated RLS
  and application authorization tests; assess dev-tool dependency findings;
  secret scan; approved push/hosting target; published MIT revision; actual video;
  duo eligibility/team details and final Devpost entry.

Follow [deployment gates](FINANCE_DEPLOYMENT_CHECKLIST.md) and
[recording script](DEMO_SCRIPT.md). No push, deployment, migration, paid call or
publication is implied by this draft. Recheck official rules before submission:
https://nebiusglobalaihackathon.devpost.com/rules
