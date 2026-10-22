# Devpost draft — not submitted

**Project:** AgentGuard — task-level compatibility testing for agents

**Track:** Coding and Agentic Engineering

**Tagline:** A tool can keep returning HTTP 200 while your agent starts
returning the wrong result. Test the task, not just the endpoint.

## What we built

AgentGuard compares MCP tool contracts and runs controlled before/after agent
tasks against candidate tool changes. It separates declared contract changes
from task outcomes. Engineers inspect exact expected/observed assertions,
observable execution traces, and an exportable machine-readable report.

The refund-agent example keeps the agent's instructions, requested refund,
currency, status and expected business outcome fixed. Candidate fixtures
change the representation, units, availability or optional metadata of its
tool. A numeric amount can change from cents to major units without changing
its schema; task assertions still detect the regression.

## NVIDIA and Nebius use

The implementation uses NVIDIA Nemotron through the Nebius Token Factory
Chat Completions API, via the AI SDK's provider and bounded agent loop.
Nemotron calls the read-only synthetic refund tool and produces an answer.
AgentGuard evaluates that actual answer in code; it does not ask an LLM to
judge itself. The model id, provider, instruction hash, usage, observable traces
and deterministic results are attached to live reports.

**Readiness qualification:** As of offline completion, this path is implemented
and SDK-tested with mock models, but no real Nebius call has been authorized
or performed. Replace this qualification with actual measured live evidence
only after verification. Simulation alone does not satisfy the runtime requirement.
No claim is made that Token Factory accelerated a development workflow that
has not been exercised. Add the real workflow experience after live testing.

## Architecture

Next.js/TypeScript UI → validated Server Actions → literal MCP comparator and
controlled task runner → optional NVIDIA Nemotron on Nebius → deterministic
assertions → side-by-side evidence and downloadable JSON.

The existing Supabase dependency dashboard remains separate. No database,
real customer data, or production payment integration is needed for the demo.

## Existing project and significant updates

AgentGuard existed before the hackathon. Its starting commit was
`2ffa63972828015570225124e28be8020c16132e`, dated 24 August 2026.
It already had a landing page, waitlist, Supabase authentication, manual REST
monitoring and an experimental MCP probe, plus a Gemini demonstration.

During the submission period we fixed a reproduced MCP false negative,
introduced versioned literal contract comparison and pagination, built a new
task-level compatibility runner with deterministic assertions, implemented
the Nemotron-on-Nebius demo path, added the compatibility UI and export,
created automated tests, and prepared open-source setup and verification docs.
See `HACKATHON_BASELINE.md` and `HACKATHON_ADDITIONS.md` for the exact boundary.

## What makes it useful

The target user is an engineer updating an agent's tool dependency. A contract
diff indicates whether the advertised interface changed; task checks show
whether selected business outcomes still hold. Both signals are useful, and
neither is presented as a universal guarantee. Unsupported schema composition
and behavioral descriptions are surfaced for review.

## Outstanding before submission

- [ ] Owner authorizes bounded real Nebius calls and configures a server-only key.
- [ ] Verify an available NVIDIA model, capture genuine live reports, and add
      factual feedback/usage observations without inventing performance claims.
- [ ] Ask before pushing the local branch or creating a PR.
- [ ] Ask before deploying; preserve local-only spend protections until reviewed.
- [ ] Provide the working demo/test-build URL and access instructions; maintain
      judge access for the judging period.
- [ ] Record a public YouTube video shorter than three minutes with real
      NVIDIA-on-Nebius use visibly demonstrated. Ask before upload/publication.
- [ ] Add final repo/demo/video URLs and authorized duo/team information.
- [ ] Review MIT visibility, README reproducibility, eligibility and official rules.
- [ ] Owner reviews and submits the final Devpost entry.

**Public repository:** https://github.com/Sachin-1712/agent-guard

**Demo URL:** pending owner-approved deployment or test-build handoff.

**Video URL:** pending recording and publication.

Official requirements: https://nebiusglobalaihackathon.devpost.com/rules

# Current submission direction: AgentGuard Finance

Track: Coding and Agentic Engineering. A synthetic task-level compatibility
test tool for refund agents: compare isolated baseline/candidate ledgers after
unit, approval or retry changes; evaluate reviewed expectations with integer
code; inspect observable tool/action traces; record reviewer notes and export
versioned evidence. Not financial advice or compliance certification.

NVIDIA/Nebius path: direct Token Factory Chat Completions with native tools,
default `nvidia/Nemotron-3_5-Lightning`, catalog-checked at runtime. Live use
remains unverified until a local key and explicit credit consent are supplied.
Do not submit offline controls as evidence of NVIDIA inference.

Deliverables prepared: working local Finance UI, MIT repository, setup and
architecture, baseline attribution, tests, evidence export, three-minute outline,
documentation-based platform observations. Still required before submission:
genuine live verification/feedback, owner-approved publication/working demo URL,
public ≤3-minute YouTube recording and final Devpost fields. Existing-project
disclosure must include both prior compatibility work and new Finance additions.

---

# 22 October current target: Best Apps and Agents

Use [Finance checkpoint](FINANCE_CHECKPOINT_2026-10-22.md) as the current source
of truth. Positioning: "AgentGuard Finance — Catch unsafe financial actions
before your AI agent ships." Safe same-key retry is a passing control; new-key
duplicate attempts and payload conflicts are distinct. Live Nemotron execution
is BLOCKED by absent local credentials/configuration, not passed. Earlier track
descriptions below are historical and must not be copied into final Devpost
without updating the category and verification status.
