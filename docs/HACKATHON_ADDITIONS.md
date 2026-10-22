# Hackathon additions — 20 October 2026

Starting SHA: `2ffa63972828015570225124e28be8020c16132e`.
Working branch: `codex/task-compatibility`. See [baseline](HACKATHON_BASELINE.md).
All changes below were made after the submission period began. The original
landing page, waitlist, Supabase accounts/RLS and monitoring UI already existed.

| Addition                        | Implementation                                                | Evidence                                                                                                                                                             |
| ------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Correct MCP contract comparison | `lib/mcp-contract.ts`                                         | Reproduced legacy declared-type false negative; literal snapshots, directional type/enum checks, required/output changes, stable ordering and legacy recapture tests |
| MCP probe integration           | `lib/probe.ts`, dashboard check action                        | Real SDK against a local JSON-RPC HTTP fixture; paginated catalog and repeated-cursor tests                                                                          |
| Task-level compatibility        | `lib/compatibility/fixtures.ts`, `assertions.ts`, `runner.ts` | Three controlled refund tasks × seven exact assertions, four candidate scenarios, before/after reports                                                               |
| NVIDIA-on-Nebius path           | `lib/compatibility/nebius.ts`                                 | Actual AI SDK tool loop verified with an offline mock model; direct provider implementation, opt-in and safety gate tests; real inference deferred                   |
| Compatibility workspace         | `/compatibility`, `components/compatibility/`                 | No-database local page, simulation/live distinction, task/trace/assertion inspection, custom contract playground, JSON export                                        |
| Reproducible testing            | `tests/`, Vitest config, package scripts                      | Unit tests, mocked provider tests, Server Action validation, actual local MCP protocol test, lint and build                                                          |
| Submission preparation          | README, MIT license, documents in `docs/`                     | Clear pre-existing/new attribution, setup, demo script, feedback and release gates                                                                                   |
| Dependency maintenance          | `package.json`, lockfile                                      | Next.js 16.4.2, MCP SDK 1.32.1 and compatible transitive updates; production audit clean at verification                                                             |

## Material changes in scope

The original tool answered “did this dependency's observed JSON shape change?”
The new workspace additionally answers “did these fixed agent tasks still
produce their expected outcomes?” The semantic-only fixture intentionally
passes structural/contract comparison and fails the amount assertions.

The refund model demo uses native SDK function tools with controlled tool
results; it is not a recording of an external production MCP agent. The MCP
transport and advertised-contract probe are separately integration-tested
against an actual local HTTP JSON-RPC fixture server.

Task values are checked in a separate assertion engine; they are not added to
the original REST fingerprint. No automatic fixes, tool writes, baseline
acceptance, scheduling, new public product API, billing, teams or alert delivery
were introduced. The original Gemini demo is retained as legacy history, with
its limitations explicitly documented.

## Verification record

- `npm run check`: passed (42 automated tests, ESLint, Next.js production build
  including TypeScript) before final browser/documentation pass.
- `npm audit --omit=dev`: zero findings after compatible updates.
- Full audit: five high-severity development-only findings through the existing
  Next.js ESLint plugin / fast-glob / micromatch / braces chain. The suggested
  force fix downgrades Next.js lint tooling; not applied.
- CLI semantic-change simulation: baseline tasks pass, candidate amount checks
  fail, unchanged contract, correct `simulation` provenance.
- Local browser verification and final test counts: see `VERIFICATION.md`.
- No live Nebius inference performed. The owner explicitly selected offline
  completion first. No speed, cost, model accuracy or live-failure claims made.
- No production Supabase database or existing user accounts accessed.
- No deployment, remote push, public upload, or Devpost submission performed.

Prepared locally by the duo's coding assistant. Do not claim the pre-existing
monitoring application was created during the hackathon.

# Finance extension — 20 October 2026

Finance starts from clean commit `1eb3698`, branch `codex/agentguard-finance`.
The original pre-hackathon baseline is `2ffa639`; the prior compatibility
extension already added MIT, MCP literal comparison and the read-only task lab.
These are retained and not relabelled as new Finance work.

Finance adds `lib/finance`, `/finance`, synthetic action tools, 27 reviewed
fixtures, 13 deterministic assertions, unit/approval/retry controls, an unchanged
control, isolated repeated runs, bounded native Nemotron tools, immutable
evidence and append-only review, JSON/HTML exports, opt-in owner/RLS SQL, monitor
drift links, financial/integration/SDK tests and browser E2E. See FINANCE_PLAN,
FINANCE_VERIFICATION and FINANCE_DEMO_SCRIPT. No baseline features were removed;
no production migration, deployment or push was performed. Live inference is
pending local credentials and consent, not claimed from mock/offline tests.

# 22 October continuation

From clean `0c73790`: corrected safe retry semantics, explicit manager/order
approval scope, canonical JSONB-safe report hashing, genuine-runtime verification
command with safe provider diagnostics and returned-model provenance, observable
intent/transactions, release-review UI and additional regression tests. Original
27 scenarios preserved; no dependencies added. See FINANCE_CHECKPOINT_2026-10-22
for accurate verification, pending live/RLS checks and current Best Apps and
Agents submission direction. No push, deployment, purchase or real transaction.
