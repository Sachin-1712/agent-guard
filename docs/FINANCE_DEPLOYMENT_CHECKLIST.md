# Finance release checklist — preparation only

Latest owner update, 22 October: Finance branch push is authorized; deployment,
merge and paid inference are not. The key is configured locally, but the owner
is waiting for promotional-credit activation and balance confirmation. Renew
spending consent before testing; do not promise that a card cannot be charged.
Remote inspection found an existing Vercel integration. Added branch-specific
`vercel.json` with `git.deploymentEnabled["codex/agentguard-finance"]=false`
to prevent an automatic deployment on this authorized push. No original branch
deployment setting, secret or Vercel dashboard configuration is changed. Earlier
absence-of-config and no-vercel.json statements below are historical.

Final hardening update: see [FINANCE_FINAL_HARDENING.md](FINANCE_FINAL_HARDENING.md)
for the latest verified revision: 142 tests, three browser E2E tests, typecheck,
lint/build and 1620 repeated offline case executions passed. The record below is
the prior readiness audit, retained with its historical counts. Live inference
and real DB/RLS remain BLOCKED. A guarded executable RLS check and local external
agent example are now documented; no production/publication guard was removed.

Audit date: 22 October 2026. Starting commit `ec47a0f`, clean
`codex/agentguard-finance`. **NO-GO for publication at this checkpoint.**
No deployment, push, merge, remote configuration change or database migration
is authorized or performed. No new product feature is required for this audit.

## 1. Live evidence gate — BLOCKED

Observed: no `.env.local`, `NEBIUS_API_KEY`, `ENABLE_LIVE_DEMO=true` or explicit
model override. Running `npm run finance:verify -- --scenario=control` returned
`BLOCKED`, exit 2. No remote inference, returned model, model behaviour, latency
or token-use measurement exists for this application yet.

The adapter was inspected: direct HTTPS Token Factory `/v1/chat/completions`,
allowlisted destination, server-only key, NVIDIA IDs checked against `/models`,
explicit environment and CLI/web spending consent, registered synthetic tools,
eight steps/case, 45s/case, 256–4096 output tokens/step, three action executions,
no provider retries. Smoke + guided pair is bounded to 17 generation steps.
The web cooldown is per process, not a distributed monetary budget.

After local configuration **and spending authorization**:

```bash
npm run finance:verify -- --scenario=control
```

Use `.env.example`; never put a key in chat, arguments, Git, screenshots or video.
Default model `nvidia/Nemotron-3_5-Lightning` remains documented in the
[official cookbook](https://github.com/nebius/token-factory-cookbook/blob/main/models/nemotron/README.md).
The [quickstart](https://docs.tokenfactory.nebius.com/quickstart) and
[tool-calling documentation](https://docs.tokenfactory.nebius.com/ai-models-inference/function-calling)
were checked. Documentation is not account/runtime verification.

Preserve stdout locally as sanitized evidence, not raw HTTP/SDK logs. For example,
after reviewing the command and opting in, create an ignored release subdirectory
and redirect the **same single invocation**, rather than making an extra call:

```bash
mkdir -p .agentguard-finance/release
npm run --silent finance:verify -- --scenario=control > .agentguard-finance/release/control-live.json
```

Check the exit code before using the artifact: 2 blocked; 1 error/incomplete;
0 completed runtime verification (financial verdicts still need inspection).
Inspect smoke returned-model ID/nonempty response, each case's `modelResponses`,
tool proposals, executed tools, attempts, final ledger, assertions, usage and
timings. Do not use configured/SDK fallback IDs as provider-returned IDs.
Passing one pair does not establish universal safety.

CLI output is an envelope, **not a UI-import feature**. The existing `/finance`
live action can separately persist a genuine pair with its own consent. With an
approved test Supabase project and the same authenticated owner, that saved
report can be viewed from a later approved hosted instance. That is previously
recorded live evidence, not a new hosted inference request. A separate pair
consumes additional credits; do not run it automatically for recording.

## 2. Isolated database gate — BLOCKED

No approved database/project identity or test accounts are configured. Follow
[FINANCE_RLS_VERIFICATION.md](FINANCE_RLS_VERIFICATION.md). No SQL was applied.
Mocks verify application gates, not real database isolation. Never disable RLS,
use the service-role client for Finance, or test against the original production
project to satisfy this gate.

## 3. Judge-facing demo audit

The existing UI supports the required story without a redesign:

| Question                    | Actual evidence to show                                                     |
| --------------------------- | --------------------------------------------------------------------------- |
| What does it do?            | Refund regression headline, synthetic merchant, guided workflow             |
| What changed?               | Scenario and version definitions; baseline/candidate starting hashes        |
| Which rule failed?          | Release-review summary and deterministic assertion table                    |
| What did the agent attempt? | `simulate_refund` intent, input, result and tool proposals                  |
| What actually committed?    | Committed transaction count/minor units and final state                     |
| Why trust the verdict?      | Reviewed fixture, integer rules, trace and JSON/HTML export                 |
| Where is Nemotron?          | Live mode and provider-returned model provenance, only after real execution |

Demonstrations remain: units (5000 expected vs 50 attempted), approval (10001
without manager approval; this simulator deliberately executes it to expose the
agent-layer failure), duplicate (new key blocked, **one** economic effect).
The positive same-key retry has two attempts and one transaction and passes.
Offline mutation traces are explicitly not Nemotron responses.

## 4. Public hosting constraints — decision required

- `NODE_ENV=production` always rejects paid live inference, even with an opt-in
  and key. Do not remove this guard or run a public development server.
- Local filesystem evidence is disabled in production. The initial synthetic
  preview may render, but saving/review/export requires configured Supabase and
  an authenticated session. An empty-config build is **not a complete hosted demo**.
- Existing `/finance` does not redirect visitors to login; it displays a sign-in
  storage error. Give judges explicit `/login` then `/finance` instructions.
- A hosted offline testing workspace plus clearly labelled genuine saved live
  evidence/video is feasible with the existing code, after DB verification.
  It does not enable new hosted inference. If judges must initiate inference
  publicly, that is an unresolved security/spend scope decision, not implemented.
- Original public probing and signup routes still exist; no distributed rate
  limiter was added. Review whole-deployment access protection and synthetic-only
  test accounts before exposing it. Do not repurpose the existing production
  AgentGuard deployment or modify PatchProof.
- [Official rules](https://nebiusglobalaihackathon.devpost.com/rules) allow a private
  project with testing credentials supplied in testing instructions. Ensure free
  working access through judging; do not publish tokens or account passwords in
  source/video. Confirm current access rules again before submission.

## 5. Proposed deployment settings — NOT applied

| Setting                | Planned value / decision                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------- |
| Repository             | Sachin-1712/agent-guard; exact reviewed Finance commit                                       |
| Project                | New isolated demo target, owner-selected; not original production                            |
| Framework / runtime    | Existing Next.js App Router, Node 24                                                         |
| Repository root        | AgentGuard repository root (contains package.json), not workspace parent                     |
| Install / build        | `npm ci` / `npm run build`; existing npm lockfile                                            |
| Persistence            | Approved synthetic-only Supabase project with verified RLS                                   |
| Live execution         | `ENABLE_LIVE_DEMO=false`; omit Nebius key from hosted demo                                   |
| Public config          | Approved test `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, site origin       |
| Service-role           | Not needed by Finance; omit unless separately approving original waitlist/demo functionality |
| Private-network bypass | Unset; never weaken SSRF                                                                     |
| Access                 | Owner-approved judge authentication and deployment protection                                |

No `vercel.json` or linked deployment identity is present in the tracked source.
Do not invent project/team IDs or add platform configuration merely for appearance.
No environment files were pulled, overwritten or uploaded. Keep secrets scoped
to the intended environment; a public prefix never makes a secret safe.

## 6. Actual non-billable verification record

Readiness audit on 22 October, source unchanged from `ec47a0f` except tests/docs:

| Check                               | Actual result                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------- |
| Unit/integration                    | 119 passed in 11 files, including three new release-gate tests                    |
| Typecheck / lint / production build | All passed                                                                        |
| Browser E2E                         | 3 passed; assertions now explicitly check approval and duplicate economic effects |
| Visual check                        | Mobile screenshot inspected; existing design retained, no UI changes needed       |
| Live control verifier               | Exit 2, BLOCKED by absent configuration; no inference calls                       |
| Real DB/RLS                         | BLOCKED; no approved project/account configuration; no database calls             |
| Production dependency audit         | `npm audit --omit=dev --json`: zero vulnerabilities, exit 0                       |
| Full dependency audit               | `npm audit --json`: five high findings, exit 1; unresolved development-tool chain |
| Secret-pattern scan                 | Zero findings within the limited scope described below                            |

The full audit flags `eslint-config-next`, `@next/eslint-plugin-next`, `fast-glob`,
`micromatch` and `braces`. The suggested fix would move eslint-config-next from
16.x to 14.2.35 (a major downgrade). No force-fix, override or lockfile rewrite was
performed. Review a compatible patched tooling path or explicitly assess this
development/build-input risk before publication. Production-only zero findings
does not make the whole dependency tree clean. Re-run audits on the exact final
revision; advisory databases change. No fresh clean-clone install was performed
in this audit; the committed npm lockfile and setup instructions were reviewed.

New mocked checks show unauthenticated Run/Load/Review/JSON/HTML requests fail
before DB queries in configured mode, production rejects inference despite a key
and opt-in, and authenticated callers still need per-run spending consent. They
prove application guard behaviour, **not real Supabase isolation**.

## 7. Release gates and publication order

- [x] MIT license present and package metadata matches; preserve attribution.
- [x] Inspect scripts, environment documentation, synthetic data and auth boundaries.
- [x] Limited pattern scan: 108 tracked files and reachable local Git patches,
      zero matches for private-key headers, selected provider-token formats and JWTs.
      A final candidate scan including the new tests/docs checked 111 files, also
      with zero matches for those patterns.
      Gitleaks was unavailable. This does not detect arbitrary/unknown token formats,
      all high-entropy strings, ignored local artifacts or remote-only branches.
- [ ] Run a maintained secret scanner on the exact release revision; never print
      findings' secret values. Dependency audits were run; resolve/assess the five
      development-tool findings above and recheck before approval.
- [ ] Obtain genuine Nebius evidence and complete runtime feedback.
- [ ] Pass actual A/B/anonymous RLS tests on approved isolated storage.
- [ ] Approve hosting target, judge access, exposed original routes and retention.
- [ ] Re-run unit/integration/E2E/typecheck/lint/build on the final revision.
- [ ] Obtain explicit approval to push the branch. Review automatic Git deployment
      hooks first: even a feature-branch push can trigger a deployment.
- [ ] Publish the reviewed revision to the public MIT repository; verify license
      detection and that judges receive the Finance revision, not an older default.
- [ ] With separate approval, create the isolated hosted demo, configure only test
      storage/auth, smoke-test it as anonymous/A/B/judge and verify no paid execution.
- [ ] Record actual app operation using the updated 2:55 script. Inspect exports
      and screen capture for secrets; upload the public video only after approval.
- [ ] Complete Devpost: Best Apps and Agents, code/demo/video URLs, access
      instructions, significant-update disclosure and genuine platform feedback.

Owner approval is still required for every publication/deployment/migration step.
The UI must not be advertised as publicly live-inference enabled under this plan.
