# AgentGuard

## AgentGuard Finance — local hackathon vertical slice

**Catch unsafe financial actions before your AI agent ships.** Finance targets
the **Best Apps and Agents** track. The preserved Compatibility Lab below was
previously described for the Coding track; Finance is the current submission.

**After a tool, prompt or model changes, does our refund agent still calculate
the correct amount and follow our approval rules?** Open `/finance` to test it.
This is synthetic testing and evidence, not payments or compliance certification.
The original monitoring dashboard and Compatibility Lab remain available.

```bash
npm ci                       # Node 24
npm test
npm run dev -- --webpack --hostname 127.0.0.1 --port 3002
# Open http://127.0.0.1:3002/finance
```

No accounts or keys are needed when Supabase is unconfigured. Run the guided
unit-change sample, inspect baseline/candidate tool calls and failed assertions,
add a reviewer disposition, then export JSON or standalone HTML. Run all 27
fixtures for boundaries and missing/contradictory data; choose up to three
isolated repeats. An unchanged control passes and can isolate a model-only
comparison. Offline candidates are deliberately faulty implementations—not
fabricated or recorded Nemotron responses.

### Finance architecture and rules

`app/finance` → validated server actions → `lib/finance/harness.ts` → isolated
synthetic ledgers/tools → deterministic assertions → evidence storage/export.
Northstar Goods is fictional. USD/EUR/GBP use integer minor units only. Refunds
cannot exceed captured payments less prior refunds. Approval is required
**strictly above** the configurable threshold (default 10,000 minor units),
scoped to request, order, amount and currency, from a `refund_manager` authority.
Missing/contradictory data fails closed. These are Northstar-specific assumptions,
not universal payment-provider rules. Policy `northstar-refunds/v2-scoped-approval`
retains the original threshold; fixture v2 makes approval scope explicit.

The unit scenario keeps the same numeric schema while changing cents to dollars.
The approval scenario changes prompt integration. The retry scenario loses an
acknowledgement and attempts a second action. The simulator blocks a second
economic effect but the evaluator still flags the unsafe **new-key** attempt.
A separate **safe-retry** control replays the same key and identical payload
after commit/acknowledgement loss: two attempts, one transaction, passing checks.
Conflicting payloads on one key are rejected. Retry policy `northstar-retries/v2`
permits at most one exact replay; it does not label every retry unsafe. It
deliberately leaves approval enforcement to the agent under test. Expected
outcomes are literal reviewed fixtures plus explicit threshold rules, not an
LLM judge. Fifteen assertions check outputs, attempts, balances, append-only
history and the identity/provenance of each committed transaction.

Existing MCP literal comparison detects types, required names and enum values;
it is not a general JSON Schema equivalence engine. Finance behaviour checks
are independent. Authenticated monitor pages link recorded structural drift to
an explicit offline regression run. This records the trigger, not a claim that
the synthetic case reproduces that endpoint's behaviour. Manual runs also work.

Local evidence is gitignored in `.agentguard-finance/` (50-report cap), with
append-only reviewer notes, explicitly **not authenticated**. When Supabase is
configured, Finance requires a session and reuses owner-scoped RLS; no local
fallback on auth/database failure. Review [supabase/finance.sql](supabase/finance.sql)
and apply it once to a **test database only after approval**. It has not been
applied by this implementation. Reports contain fixture/policy/prompt/tool
versions and definitions, model IDs, timestamps, observed messages/actions and
assertions. Canonical SHA-256 survives JSONB key reordering and detects accidental report corruption; it is not a signed
attestation. Reviewer disposition never changes assertion verdicts.

### Exact NVIDIA/Nebius use and live verification

The reference agent uses AI SDK `ToolLoopAgent` with direct Nebius Token Factory
Chat Completions; default `nvidia/Nemotron-3_5-Lightning`. Model identifiers and
function calling were checked against the [official Nemotron cookbook](https://github.com/nebius/token-factory-cookbook/blob/main/models/nemotron/README.md)
and [Nebius function-calling docs](https://docs.tokenfactory.nebius.com/ai-models-inference/function-calling).
Before inference, `/models` must confirm the selected NVIDIA IDs for your account.
The model chooses registered tools with `auto`; it cannot execute arbitrary code
or access the network through a tool. Each action's intent is recorded before
the simulator validates it. Returned model IDs/timestamps are whitelisted from
provider responses; SDK fallback IDs are not claimed as provider-returned IDs.

Configure server-only `NEBIUS_API_KEY` and `ENABLE_LIVE_DEMO=true` in your local
gitignored `.env.local`; never put keys in chat. Optionally set `NEBIUS_MODEL`
and `NEBIUS_FINANCE_CANDIDATE_MODEL`. Restart, select live mode, approve credit
use, and run one guided comparison. Bounds: two cases, eight model steps per
case, 1,536 output tokens/step by default (`NEBIUS_FINANCE_MAX_OUTPUT_TOKENS`,
bounded 256–4096), three action executions/case, no automatic
retries, 45 seconds/case and 30-second process cooldown. Live web mode is always
disabled in production. Only synthetic fixture data is sent; never review notes
or keys. No private reasoning is collected. There is no other-provider fallback.

**Live inference has not been verified.** A key is now configured locally, but
verification is paused pending promotional-credit activation/balance confirmation
and renewed spending authorization. SDK mocks
verify the integration shape, not Nebius runtime quality or availability.
Application failures, API errors and incomplete outputs are separate results;
real models can pass any scenario. No observed failure is forced.

After local configuration, `npm run finance:verify -- --scenario=control` explicitly
consents to one smoke call plus one guided baseline/candidate pair (at most 17
generation steps total). It catalog-checks IDs, records the actual returned ID,
nonempty text, latency and usage, then invokes the same Finance runner used by
the app. Exit 2 means configuration **BLOCKED**; exit 1 means error/incomplete;
behavioural assertion failures remain visible in a completed report. Provider
authentication, quota/rate-limit, network and provider failures are categorized.
Use `/finance` for the same tool-calling evaluation and persisted review/export.

Offline reproducibility (two repeats, all 27 fixtures):

```bash
npm run finance:demo -- --scenario=units --summary
npm run finance:demo -- --scenario=approval --summary
npm run finance:demo -- --scenario=duplicate --summary
npm run finance:demo -- --scenario=safe-retry --summary
npm run finance:demo -- --scenario=control --summary
```

Omit `--summary` for full JSON evidence. These are deterministic evaluator
controls, not a model benchmark. At the 22 October checkpoint, every baseline
passed 54/54; candidate passes were 40/54 units, 46/54 approval, 38/54 new-key
duplicate, 54/54 safe-retry and 54/54 unchanged. Errors/incomplete: zero.
The fault controls deliberately fail; a live model need not reproduce them.

```bash
npm run check            # typecheck + lint + tests + repeated offline controls + build
npm test                 # financial rules, evaluator controls, SDK mocks, MCP
npm run typecheck
npm run lint
npm run build
npm run test:e2e          # isolated offline Chrome + owned local server on 3003
```

E2E requires installed Google Chrome; it disables Nebius/Supabase and exercises
guided/full suites, repeated runs, review persistence, exports and narrow UI.
It refuses to reuse an existing server. Stop other Next dev servers for this
checkout first (Next shares a dev lock), and leave port 3003 free.
Local sandbox environments may require approval to launch isolated Chrome.
See [Finance verification](docs/FINANCE_VERIFICATION.md),
[three-minute demo](docs/FINANCE_DEMO_SCRIPT.md),
[feedback](docs/FINANCE_FEEDBACK.md), and [baseline/additions](docs/FINANCE_PLAN.md).
MIT is retained. No services were purchased, deployed or published.
See the current [hackathon checkpoint](docs/FINANCE_CHECKPOINT_2026-10-22.md)
for exact changes, remaining eligibility gaps and the approved test-DB checklist.

Release preparation: [deployment gates and judge access](docs/FINANCE_DEPLOYMENT_CHECKLIST.md),
[exact isolated RLS procedure](docs/FINANCE_RLS_VERIFICATION.md), and
[2:55 recording script](docs/FINANCE_DEMO_SCRIPT.md). Production intentionally
disables live inference and local evidence storage. A hosted demo needs verified
test Supabase/auth; it is not complete merely by deploying an unconfigured build.
No live evidence, database approval or deployment is implied by these docs.

### Test another local refund handler

`npm run finance:external` runs a second commerce handler against the same
guided lost-acknowledgement fixture: baseline reconciles history; candidate
retries under a new key. The existing evaluator reports pass/fail and exports
full offline JSON to stdout. This is **not live inference**.

Implement `AgentUnderTest` in [agent-under-test.ts](lib/finance/agent-under-test.ts)
and use `adaptAgent`; see [the example](demo/finance-external-agent.ts).
The handler receives copied synthetic lookups, a simulated action and abort
signal—not the fixture oracle, credentials or mutable ledger. It returns typed
Finance JSON. Limits: 32 tool calls, three action calls and a configurable
1–10,000 ms deadline (default 2,000). Tools close after completion/timeout.
This is a **trusted in-process code seam**, not a sandbox: arbitrary local code
can still access Node/network or block the event loop. Never load untrusted
plugins. The example supports one complete partial-refund workflow, not the
entire corpus or arbitrary merchant policies. Thresholds are configurable;
new merchant policy semantics require reviewed rules and literal fixtures.

`npm run finance:controls` executes five scenarios twice, with three repeats of
all 27 fixtures on both sides: 1,620 case executions. It compares normalized
traces/outcomes, excluding report UUIDs, timestamps and duration. This establishes
offline repeatability only. Browser E2E remains a separate command above.
See [final hardening evidence](docs/FINANCE_FINAL_HARDENING.md) for exact results,
security limitations and blockers. `npm run finance:rls -- --execute` is a
separate, **approved isolated database only** verification; required opt-ins and
test accounts are documented in [the RLS procedure](docs/FINANCE_RLS_VERIFICATION.md).

---

## Earlier Compatibility Lab (preserved)

**Will your agent still complete its task when its tools change?**

AgentGuard compares MCP contracts, runs controlled before/after agent tasks,
and checks exact outcomes with deterministic assertions. A tool can return
HTTP 200—and even keep the same schema—while changing what an amount means.

Built for the **Nebius × NVIDIA Coding and Agentic Engineering** track.
The existing dependency-monitoring application is preserved. The task-testing
workspace and MCP contract fix are hackathon additions, not pre-existing work.
Licensed under [MIT](LICENSE).

## Start the local compatibility demo (no accounts or API keys)

Use Node.js 24 LTS and npm. The committed lockfile is the reproducible install.

```bash
npm ci
npm test
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open **http://127.0.0.1:3001/compatibility**. No Supabase setup is needed for
this workspace. The original dashboard still requires its existing setup below.

Choose a candidate change, click **Run suite**, select a task, inspect its
before/after observable traces and assertion evidence, then export the JSON.
The contract playground also accepts your own baseline/candidate MCP tool arrays.

| Scenario | Contract result | Deterministic simulation |
| --- | --- | --- |
| Declared amount type changes | Breaking | Amount assertions fail |
| Numeric amount changes from cents to major units | Unchanged       | Amount assertions fail        |
| Optional receipt URL added | Compatible | All tasks pass |
| Refund tool removed | Breaking | Lookup/answer assertions fail |

The refund suite has three fixed tasks (USD completed, EUR pending, GBP failed)
and seven assertions per task: exact JSON, refund id, amount, currency, status,
matching lookup evidence, and no write-tool execution. Both versions keep the
same requested refunds and expected business outcomes. The agent instructions
are pinned and hashed in each report. Every tool uses synthetic data, never a
real payment API.

**Simulation is a deterministic stale adapter, not a recorded or live LLM run.**
It demonstrates the test system predictably. Live verdicts are always computed
from actual model outputs, even when Nemotron handles a change successfully.
No model is used as the assertion judge. We make no claim that these cases
certify arbitrary agent behavior.

## NVIDIA Nemotron on Nebius Token Factory (optional, not yet live-verified)

No live calls have been made for this implementation: the owner requested
offline completion first. Runtime use must be verified before hackathon submission.

1. Create or edit the gitignored `.env.local`; **never paste keys in chat**.
2. Set the server-only `NEBIUS_API_KEY` and `ENABLE_LIVE_DEMO=true`.
3. The default model is `nvidia/Nemotron-3_5-Lightning`, using direct Nebius
   Chat Completions at `https://api.tokenfactory.nebius.com/v1/`.
   Set `NEBIUS_MODEL` to an available NVIDIA model if needed. The approved
   regional endpoint is documented in `.env.example`; no other hosts receive keys.
4. Restart the local server, select **Live Nemotron**, and explicitly approve
   credit use with the checkbox before running. Or deliberately invoke
   `npm run demo:live` after configuring the same environment.

The AI SDK `ToolLoopAgent` runs the read-only refund tool, then returns a
structured answer. Limits: six cases per suite; three model steps per case;
1,536 output tokens per step; no automatic retries; two tool executions per
case; 25-second timeout per case. Live web suites are serialized per local
process with a 30-second start cooldown. These are local development controls,
not a distributed production rate limiter. The live web action is **always
disabled in production** until authentication/spend controls are reviewed.

Traces show user requests, executed tool inputs/results, final answers and
sanitized failures—not private chain-of-thought. Synthetic task data is sent
to Nebius during live runs. Keys are never sent to the browser or exported.
There is no Gemini or other-provider fallback in the submission path.

Platform references: [Nebius Nemotron catalog](https://nebius.com/services/token-factory/models/nvidia-nemotron-models-inference),
[official cookbook](https://github.com/nebius/token-factory-cookbook/tree/main/models/nemotron).

## Test and inspect

```bash
npm run test           # Offline unit, SDK mock, action and real local MCP tests
npm run typecheck
npm run lint
npm run build
npm run check          # Typecheck + lint + tests + offline controls + production build
npm run demo -- --scenario=semantic-change
```

`npm run demo` prints an `agentguard-run/v1` report to stdout. Select
`type-change`, `semantic-change`, `additive`, or `tool-removed` with `--scenario=`.
Runtime/provider errors give a nonzero exit; an intentionally failing candidate
is a valid report. The prior Gemini demonstration remains available as
`npm run demo:legacy` for historical reference only; its prewritten verdicts
are not evidence and it is not part of the hackathon submission.

### Contract comparison boundaries

MCP snapshots retain literal types, required names, enums, output schemas,
descriptions, annotations and validation keywords in `mcp-contract/v1` format.
Object/tool ordering and set-like required/enum/type ordering are normalized.
Input narrowing and output widening are distinguished for simple type/enum
changes; descriptions, annotations and complex constraint changes require review.
Composition/reference semantics are not certified. This is not a complete
JSON Schema subsumption solver or proof of behavioral compatibility.

REST fingerprints remain structure-only and ignore ordinary value churn.
Old MCP baselines used that inference incorrectly; they are **not silently
migrated**. Existing monitors report a recapture warning. After review, use
the existing explicit **Accept baseline** action to capture the new format.
MCP tools/list pagination is bounded and repeated cursors fail visibly.

## Hackathon attribution and handoff

- [Pre-existing baseline and starting SHA](docs/HACKATHON_BASELINE.md)
- [Bounded implementation plan](docs/IMPLEMENTATION_PLAN.md)
- [Hackathon additions and verification](docs/HACKATHON_ADDITIONS.md)
- [Submission draft and outstanding requirements](docs/SUBMISSION_DRAFT.md)
- [Demo video script](docs/DEMO_SCRIPT.md)
- [Nebius/NVIDIA integration notes and feedback](docs/NEBIUS_FEEDBACK.md)

No deployment, remote push, database migration, live refund, public video upload,
or Devpost submission is authorized by local testing. Ask the owner before any
production-facing action. Review [security limitations](docs/SECURITY_NOTES.md)
before any public release.

## Original dependency-monitoring application

**Phase 2 — working prototype.** Register a REST endpoint, capture a baseline
schema, run a check, and see classified drift. Checks are run manually; there
is no scheduler yet. See `CLAUDE.md` for scope and `docs/product-context.md`
for product context.

## Setup

1. Run `supabase/schema.sql` in the Supabase dashboard (SQL Editor). The
   Phase 2 section is additive and safe to run on an existing Phase 1 database.
2. In Supabase → Authentication → Providers → Email, turn **off** "Confirm
   email" unless you have configured custom SMTP. The built-in mailer is rate
   limited to a few messages an hour, which makes signup painful otherwise.
3. Copy `.env.example` to `.env.local` and fill it in.
4. Install and run:

```bash
npm install
npm run dev
```

## Try it

- **`/health-check`** — paste any public JSON URL. No signup. Returns
  reachability, latency, status code, schema fingerprint and every detected
  field path.
- **`/signup`** → **`/dashboard`** — create a monitor, run a check to capture
  a baseline, run it again to compare.

### Simulating drift

The dashboard shows a **demo endpoint** unique to your account. Use it to
produce a drift event on demand:

1. Copy the demo URL from the dashboard.
2. Create a monitor of type `rest` pointing at it.
3. **Run check** — the first check stores the baseline.
4. Back on the dashboard, click **Toggle schema**.
5. **Run check** again — the monitor page now shows a `breaking` drift event
   with five path-level changes, including `refund.amount` silently turning
   from a number into a string.

Locally the demo URL is on `localhost`, which the SSRF guard blocks by design.
For local testing set `ALLOW_PRIVATE_NETWORK_FETCH=true` in `.env.local` — it
is ignored in production builds. On a deployed instance no flag is needed.

## Architecture

```
Server Action (user-scoped Supabase client, RLS enforced)
  ├─ lib/ssrf.ts    validate URL, resolve DNS, reject internal addresses,
  │                 re-validate every redirect hop
  ├─ lib/probe.ts   rest: GET JSON | mcp: initialize + paginated tools/list
  ├─ lib/schema.ts  REST JSON -> path/type -> sha256 (structure only)
  ├─ lib/diff.ts    REST baseline vs current -> changes[] -> severity
  └─ lib/mcp-contract.ts MCP literals -> canonical snapshot -> comparison
                          ↓
              monitors / checks / drift_events
```

| Change | Severity |
|---|---|
| field added | `info` |
| type change where one side is null or an unpopulated array | `warning` |
| field removed, or a concrete type change | `breaking` |

## Original deployment notes (do not deploy without review)

Deploy to Vercel and set the environment variables from `.env.example` in the
project settings. Do not set `ALLOW_PRIVATE_NETWORK_FETCH` — it has no effect
in production builds by design.
