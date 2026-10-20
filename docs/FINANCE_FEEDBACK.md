# Genuine NVIDIA / Nebius feedback log

## Observed during implementation

- Official Nemotron cookbook lists `nvidia/Nemotron-3_5-Lightning`; the integration
  uses that exact identifier rather than inferring an Ultra identifier from
  marketing names. Account availability is separately checked via `/models`.
- Nebius function-calling documentation describes `auto` and explicit function
  selection. The runner uses those choices rather than assuming generic
  `required` is supported.
- OpenAI-compatible Chat Completions lets the existing AI SDK provider be reused
  directly; no gateway or other-provider fallback is needed.

Sources: [official cookbook](https://github.com/nebius/token-factory-cookbook/blob/main/models/nemotron/README.md),
[function-calling docs](https://docs.tokenfactory.nebius.com/ai-models-inference/function-calling).
Documentation inspected 20 October 2026. These are documentation/integration
observations, **not measured production or live model feedback**.

## Pending genuine runtime feedback

No local key was configured; no Nebius calls have been made for Finance. After
an explicitly consented live run, record date, region, model ID, catalog/API
success/errors, observable tool-call correctness, output completeness and
measured timings from the report. Note whether the candidate passed the change.
Do not invent reliability, latency, cost or NVIDIA model-quality findings.
