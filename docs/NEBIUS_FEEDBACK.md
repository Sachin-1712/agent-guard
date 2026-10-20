# Nebius and NVIDIA integration notes / feedback draft

## What was implemented and verified offline

- Direct Token Factory Chat Completions integration with an explicit NVIDIA
  Nemotron model; no non-Nebius gateway or alternate-provider fallback.
- Model defaults sourced from the official Nebius catalog/cookbook, not assumed
  from another provider's model list.
- Bounded AI SDK tool loop, synthetic refund lookup, observable trace capture,
  usage fields and deterministic verdicts verified using the SDK's mock model.
- Explicit missing-key/opt-in/provider-destination checks; no real requests
  made during offline development.

## Feedback based on integration design

The OpenAI-compatible Chat Completions interface allows the existing TypeScript
application to use a provider adapter instead of implementing a new transport.
Explicit model ids, regional endpoint guidance, tool-calling examples and
examples of structured-output failure handling are especially important for
reproducible evaluation tools. Tool fixtures and assertions should remain
provider-independent so platform/model upgrades can be tested consistently.

These are integration observations, not measured claims about hosted inference.

## Complete after the first authorized live run

- Available NVIDIA model and exact Nebius endpoint used.
- Authentication/onboarding friction, actionable errors and credit visibility.
- Whether tool arguments/results behaved as documented for the selected model.
- Actual structured-answer conformance and observed task verdicts.
- Measured run latency and token usage (never substitute fixture timings).
- Any timeout, output-budget or model-availability issues and how they surfaced.
- Whether Token Factory accelerated the actual development/testing workflow.

No Nemotron accuracy, cost, throughput, latency or platform reliability claim
is supported yet. Owner requested “Finish offline first; no live calls yet.”

References:
- https://nebius.com/services/token-factory/models/nvidia-nemotron-models-inference
- https://github.com/nebius/token-factory-cookbook/tree/main/models/nemotron
