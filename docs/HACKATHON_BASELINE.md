# Pre-existing baseline — recorded 20 October 2026

Repository: https://github.com/Sachin-1712/agent-guard

Baseline commit: `2ffa63972828015570225124e28be8020c16132e` (24 August 2026).
Default branch at inspection: `claude/landing-page-waitlist-xl8jnr`.
Hackathon working branch: `codex/task-compatibility`.
The fresh clone was clean. No existing files were changed before these checks.
PatchProof is a separate checkout and is not part of this work.

## Already implemented before the hackathon

- Next.js 16.3.1 / React 19 / TypeScript / Tailwind application.
- Landing page, pricing/waitlist experiment, Supabase authentication and RLS.
- Authenticated dependency monitors, manually captured REST baselines, checks,
  drift history and baseline acceptance.
- Structure-only REST inference and fingerprints, severity classification.
- Experimental MCP Streamable HTTP probing through the official MCP SDK.
- SSRF-guarded fetch with documented DNS-rebinding residual risk.
- Public one-shot health check and per-account schema-toggle demo endpoint.
- Gemini-powered command-line refund-agent demonstration.

## Baseline verification

Runtime: Node.js `v24.4.1`. Installed the committed lockfile using
`npm ci --ignore-scripts`. No application credentials were configured.

- `npm run lint`: PASS.
- `npm run build`: PASS, including TypeScript and static page generation.
- Automated test suite: none present; no `test` script.
- `npm audit`: 40 dependency findings (5 moderate, 30 high, 5 critical).
- Production-only audit: 16 findings (5 moderate, 6 high, 5 critical).
  Counts include transitive effects, not 40 independently exploitable flaws.
  Applicability and fixes need review; do not deploy this baseline as-is.

## Reproduced MCP defect

`lib/probe.ts` feeds advertised JSON Schemas into `inferSchema`, which records
JavaScript value types rather than declared contract constraints. Changing
`tools.get_refund.inputSchema.properties.amount.type` from `"number"` to
`"string"` produces identical maps and SHA-256 fingerprints, and
`diffSchemas(before, after)` returns `[]`. Changes to required-field names,
enum members and other schema literals can be missed for the same reason.

The REST inference engine is not itself an MCP contract comparator. Its
structure-only behavior must remain intact for ordinary response values.

## Demo limitations at baseline

The Gemini demo prints predetermined correct/incorrect labels without
asserting the returned answer. It changes the amount, currency, status and
customer between versions, so it is not a controlled compatibility test.
No task-level assertions, replay provenance, machine-readable run report,
or before/after trace comparison exists. Live model behavior was not verified.

## Attribution boundary

All functionality above predates the submission period (which begins
26 August 2026). Hackathon additions must be listed separately in
`docs/HACKATHON_ADDITIONS.md`, referenced from the README and submission draft.
Do not describe the original application as newly built for the event.
