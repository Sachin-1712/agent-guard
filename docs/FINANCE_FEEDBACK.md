# Genuine NVIDIA / Nebius feedback log

## Observed during implementation

- Official Nemotron cookbook lists `nvidia/Nemotron-3_5-Lightning`; the integration
  uses that exact identifier rather than inferring an Ultra identifier from
  marketing names. Account availability is separately checked via `/models`.
- Nebius function-calling documentation describes `auto` and explicit function
  selection. Finance uses `auto` rather than assuming generic
  `required` is supported.
- OpenAI-compatible Chat Completions lets the existing AI SDK provider be reused
  directly; no gateway or other-provider fallback is needed.

Sources: [official cookbook](https://github.com/nebius/token-factory-cookbook/blob/main/models/nemotron/README.md),
[function-calling docs](https://docs.tokenfactory.nebius.com/ai-models-inference/function-calling).
Documentation rechecked 22 October 2026. These are documentation/integration
observations, **not measured production or live model feedback**.

## Pending genuine runtime feedback

No local key was configured; no Nebius calls have been made for Finance. After
an explicitly consented live run, record date, region, model ID, catalog/API
success/errors, observable tool-call correctness, output completeness and
measured timings from the report. Note whether the candidate passed the change.
Do not invent reliability, latency, cost or NVIDIA model-quality findings.

## Readiness audit: specific feedback and honest gaps

| Area              | Observed evidence                                                                                                                      | Assessment / next measurement                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Onboarding        | Documentation's base URL and server-side environment pattern map directly to the existing adapter. No account/key was configured here. | Documentation integration worked; account onboarding and credit activation are not evaluated.                                    |
| Model discovery   | Cookbook gives an exact Nemotron ID; the app checks `/models` before inference.                                                        | Separates catalog/configuration errors from task failures. Account availability is unverified.                                   |
| Tool calling      | Registered tools, JSON validation, `auto`, and provider-response handling work in offline HTTP/SDK mocks.                              | Protocol integration is tested, not actual Nemotron tool accuracy. Measure proposals, executions and invalid calls after opt-in. |
| Model behaviour   | No real completions exist. Deterministic fault adapters are explicitly labelled.                                                       | Not evaluated. Record the real verdict and keep any correctly handled candidate change.                                          |
| Latency and usage | Code records elapsed time and usage; tests verify extraction from mocked responses.                                                    | No measured Nebius latency, throughput or cost. Mock/local timings are not provider performance.                                 |
| Limits            | Production live mode is disabled; local execution has bounded steps/time/tokens and no provider retries.                               | Application safeguards, not claims about provider limits or a monetary spending cap.                                             |
| Fit for our needs | OpenAI-compatible Chat Completions allowed reuse of the installed AI SDK without another dependency or gateway.                        | Architectural fit appears suitable; runtime fitness remains unresolved until a genuine tool-calling run completes.               |

Actionable documentation suggestion from this integration work: expose a clear,
model-specific capability matrix for tool choice/structured output and distinguish
marketing names from exact API identifiers. This is an implementer's suggestion,
not a claim that a live call failed or that these capabilities are absent.

After verification, append actual date/model/region, smoke status, task verdict,
tool sequence, invalid proposals, per-case latency and reported token counts.
State sample size and timeouts. Do not fill gaps with invented numbers.
