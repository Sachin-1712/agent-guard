# AgentGuard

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
| Numeric amount changes from cents to major units | Unchanged | Amount assertions fail |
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
npm run check          # Tests + lint + production build (includes TypeScript)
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
