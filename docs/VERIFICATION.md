# Local verification — 20 October 2026

## User story

Engineer selects a candidate tool change → Next.js Server Action validates it →
controlled refund runner compares baseline/candidate behavior → deterministic
assertions and observable traces render → engineer downloads the run evidence.

No Supabase configuration, production endpoints, real refunds or live model
calls were used. The owner explicitly deferred live Nebius verification.

## Automated checks

A clean lockfile reinstall with `npm ci --ignore-scripts` completed successfully
after implementation (603 packages). Runtime checks below use that dependency set.

`npm run check` passed: **42 tests across five files**, ESLint, Next.js 16.4.2
production build, TypeScript and static route generation. `/compatibility`
builds as a dynamic route; the original routes remain present.

- Contract regression: declared number/string changes no longer collide.
- Canonical ordering, required fields, directional enums/types, output schema,
  tool identity/removal, description/annotation review, reference limitations,
  escaped names, nesting/duplicate limits and legacy baseline recapture.
- REST structure-only semantics, concrete drift and nullable ambiguity retained.
- Actual local HTTP JSON-RPC MCP fixture through the SDK and guarded transport,
  including paginated tools/list and repeated-cursor rejection.
- Production private-network protection remains effective even if the local
  bypass environment variable is set.
- All refund fixtures, exact assertions, correct-looking answers without
  evidence, malformed JSON and wrong values.
- Actual AI SDK tool loop using a mock language model, including an observed
  candidate success (not forced failure), provider errors and wrong-id lookups.
- Server Action input validation and live-production/consent safety gates.

## Browser-to-server evidence

Verified in the in-app browser against a loopback-only local server on port 3001.

| Boundary | Evidence |
| --- | --- |
| Workspace renders | `/compatibility` HTTP 200; no database setup required; simulation provenance visible |
| UI → Server Action | Server logs show `runSuite("semantic-change", "simulation", false)` POST 200 |
| Semantic fixture → assertions | Contract compatible / zero changes; baseline 3/3 pass; candidate 0/3; amount checks fail |
| Selected EUR task → traces | Baseline tool amount 6100 → answer 61.00 EUR; candidate amount 61 → answer 0.61 EUR; pending status preserved |
| Positive candidate | Additive fixture produces baseline 3/3, candidate 3/3 and candidate assertions 21/21 |
| Custom contract comparison | Playground returns breaking change at `/tools/get_refund/outputSchema/properties/amount/type` |
| Invalid input → error UI | Pasting `not-json` produces a specific validation message, not a crash or fabricated result |
| Export → real file | Downloaded `agentguard-run/v1` JSON parsed successfully: additive scenario, simulation, model null, pass, three baseline and three candidate results, 21 passing candidate assertions |
| Narrow viewport navigation | Fixed missing view controls when the desktop sidebar is hidden; task results, diff and playground remain reachable |

Screenshot and an exported example are local handoff artifacts outside the
repository. They are explicitly simulations, not evidence of real inference.

## Dependency/security state

Compatible updates applied locally. `npm audit --omit=dev`: **zero findings**
at verification. Full audit retains five high-severity development-only
findings through the Next.js lint plugin's glob dependencies. No force
downgrade was applied. The original SSRF DNS-rebinding residual risk and
anonymous health-check rate-limiting gap remain documented release blockers.

## Not verified / not performed

- Real NVIDIA Nemotron inference on Nebius, actual model availability,
  provider latency/token costs and live trace capture.
- Original authenticated Supabase dashboard against a database or RLS in a
  running database; existing session/RLS boundaries were preserved in source.
- Production deployment, production migration, remote push/PR, video upload
  or Devpost submission. These require the owner's direction.

Passing included cases does not certify arbitrary agents, JSON Schema
equivalence, or production security. See `SECURITY_NOTES.md` and the submission
readiness checklist before release.
