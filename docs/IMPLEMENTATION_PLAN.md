# Bounded implementation plan

Approved direction: task-level compatibility testing for agents, targeting
the Coding and Agentic Engineering track. Keep the existing Next.js/MCP stack,
Supabase isolation, monitor workflow, landing page and REST fingerprint semantics.

1. **Baseline:** record the starting SHA, existing features and verification
   results before changes. Use a new local `codex/` branch.
2. **MCP contracts:** compare actual schema literals using a separately
   versioned canonical representation. Handle tool identity, input/output
   schemas, required fields, enums, descriptions and basic constraints. Classify
   known changes conservatively; unfamiliar schema changes require review,
   not a false guarantee of compatibility. Detect legacy MCP baselines and
   require explicit recapture. Support paginated tools/list and bounded limits.
3. **Tests:** regression tests for the reproduced defect, stable ordering,
   tool removal/addition, required/enum/type/output changes, unchanged REST
   behavior and malformed inputs. Test tasks and model-runner error paths.
4. **Refund suite:** controlled fixture variants, pinned agent instructions,
   deterministic assertions on amount, currency, status, identifiers and tool
   execution. Include a semantic-only change that contract diff cannot detect.
   Recorded/simulated runs must be distinct from live Nemotron results.
5. **Nebius runner:** server-only Token Factory credentials, NVIDIA Nemotron
   model, bounded tools/steps/tokens/timeouts, simulated read-only refunds only.
   Use actual observed output for verdicts, never an LLM judge or hard-coded
   success label. No silent provider fallback. Export observable messages and
   tool calls, not private chain-of-thought. Live runs are opt-in.
6. **Workspace UI:** a separate `/compatibility` workspace that runs without
   Supabase, shows baseline/candidate contracts, task assertions, before/after
   observable traces and downloadable JSON reports. Preserve the original
   dashboard. No new product API, scheduler, billing or production data writes.
7. **Deliverables:** MIT license (user-approved), local setup, tests and live
   configuration instructions, before/after feature attribution, honest
   platform feedback, submission draft and a sub-three-minute demo script.
8. **Verification:** tests, lint, type checks, build and local browser flow;
   report live inference as unverified until a real authorized call succeeds.

## Acceptance boundary

Contract compatibility and task compatibility are separate results. Passing
the included cases is evidence for those cases, not a universal safety proof.
Unsupported JSON Schema constructs surface a review requirement. Generated
explanations cannot override assertion results.

No deployment, remote push/PR, production migration, real refunds, production
dependency calls or public video/submission without asking first. Live calls
consume Nebius credits and require deliberate opt-in and configured credentials.
