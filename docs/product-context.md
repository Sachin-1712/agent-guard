# AgentGuard — product context

Reference material for anyone (human or agent) working in this repo.

**Hackathon extension:** The original context below is preserved for attribution.
As of 20 October 2026, `/compatibility` adds a bounded task-level testing
workspace with deterministic assertions and an optional Nemotron-on-Nebius
runner. MCP contract comparison has been corrected to retain schema literals.
See `HACKATHON_BASELINE.md`, `HACKATHON_ADDITIONS.md` and the README for current
behavior and limitations; the old MCP normalization paragraph below describes
the baseline implementation, not the fixed comparator.

## The problem

AI agents discover and call tools at runtime — via MCP or plain REST — with no
compile-time contract check. When a tool's schema drifts, the agent does not
throw an error. It adapts and returns wrong output. The failure is silent, and
the engineer finds out from a customer, not a pager.

Existing tooling misses this:

- **CI tools** (oasdiff, openapi-changes) only catch changes when *you* deploy,
  not when the *other side* changes.
- **Uptime monitors** return 200 OK while the payload silently drifts.
- **MCP tool catalogs** ship breaking changes with no semver and no changelog.

## Supporting evidence

- 10,000+ active public MCP servers; 97M+ monthly SDK downloads (Anthropic,
  Dec 2025).
- ~41% of APIs experience schema drift within 30 days, ~63% within 90; field
  additions are ~86% of drift events (KushoAI, Mar 2026 — vendor-published,
  treat as directional).
- 17.2% of "live" remote MCP servers in public registries are actually dead
  (MCP Queen, Jul 2026).

## Who pays

Humans, not agents. Agent-native payment rails (x402, Stripe MPP) exist but
real commercial volume is negligible as of 2026. Monetise the human engineer
on the hook for the outage; be agent-ready as a distribution wedge.

## Product shape (target, not current scope)

Register a dependency (REST endpoint or MCP server URL) → learn a baseline
schema fingerprint from multiple samples → poll on a schedule → classify any
change as breaking / warning / info → alert via Slack or webhook with the exact
dot-notation field path that changed.

### Eventual API surface

- `POST /v1/monitors` — create a monitor
- `GET  /v1/monitors/:id` — status + current baseline
- `GET  /v1/monitors/:id/drift` — drift event history
- `POST /v1/monitors/:id/baseline` — re-learn baseline
- `POST /v1/check/:id` — force an immediate check

### Drift event shape

```json
{
  "event": "drift",
  "monitor_id": "mon_123",
  "severity": "breaking",
  "changes": [
    {
      "path": "tools.refund.inputSchema.amount.type",
      "from": "number",
      "to": "integer",
      "note": "type changed"
    }
  ],
  "detected_at": "2026-08-15T09:22:00Z"
}
```

## Pricing (fake-door test)

- Free — 5 monitors, daily checks, 7-day history
- Pro $29/mo — 25 monitors, 15-min checks, 90-day history, Slack
- Team $99/mo — 100 monitors, 5-min checks, PagerDuty, 1-yr history

## Known risks

- Competitors exist (FlareCanary, DriftGuard, Diffmon, API Drift Alert). The
  moat is not the diff engine; it is accumulated historical drift data plus
  workflow lock-in.
- Willingness to pay is unproven. Phase 1 exists to test exactly this.
- Kill criteria: if no team connects a real production dependency and nobody
  pays within ~6–8 weeks of a focused launch, stop.

## Security notes

- **Implemented (Phase 2):** every fetch of a user-supplied URL goes through
  `safeFetch` in `lib/ssrf.ts`. It rejects non-HTTP(S) protocols and embedded
  credentials, resolves the hostname and refuses any private, loopback,
  link-local (including `169.254.169.254` and `metadata.google.internal`),
  CGNAT, multicast or reserved address across IPv4, IPv6 and IPv4-mapped
  forms, and re-validates every redirect hop. Requests are capped at 10s and
  2MB.
- **Known residual risk:** a DNS rebind between the address check and the
  socket connect (TOCTOU) is not closed. Closing it requires pinning the
  connection to the already-validated IP via a custom undici agent. Worth
  doing before any untrusted public signup.
- **Still outstanding:** stored upstream credentials encrypted at rest and
  never logged (no credential storage exists yet — monitors are unauthenticated
  GETs only).
- The public `/health-check` route runs a probe for anonymous callers and has
  no rate limiting yet. Add one before promoting it publicly.

## Phase 2 implementation notes

What the prototype actually does, as distinct from the target product above:

- Schema inference flattens a JSON document to a sorted map of dot-notation
  path to type (`refund.tags[]` -> `string`). The fingerprint is a sha256 over
  those pairs — **structure only**, so value churn never looks like drift.
- Severity: field added -> `info`; field removed or a concrete type change ->
  `breaking`; a change where either side is `null` or an unpopulated array ->
  `warning`, since one sample cannot distinguish a nullable field from a
  changed one.
- One `drift_event` row per check that found changes, holding the full
  `changes[]` array with the worst severity promoted to the event.
- Baselines are learned from a **single** sample on the first successful check.
  Multi-sample baselines are the obvious next accuracy win.
- MCP monitoring normalizes `tools/list` output into the same path map, so tool
  schemas diff through the identical engine. Experimental: it assumes
  Streamable HTTP with no auth.
- A per-user demo endpoint (`/api/demo/<id>`) serves one of two payloads and
  can be toggled from the dashboard, so drift can be produced on demand.
