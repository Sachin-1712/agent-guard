# Demo script — target 2 minutes 45 seconds

This is a recording plan, not a claim that a video or live run exists.
Keep every simulation clearly labeled on screen. Do not use an offline
simulation as evidence of NVIDIA/Nebius runtime use.

## Prerequisites

1. Finish local offline checks, then obtain authorization for live verification.
2. Configure the server-only Nebius key and explicit local live opt-in.
3. Run one genuine live suite and inspect/export the actual report. If the
   candidate passes, report that outcome honestly; do not force a failure label.
4. Confirm a genuine live execution is visible in the recorded demonstration.
   If a live suite is too slow, show the real recorded run/report with its
   provenance and explain the edit. Never relabel a simulation as recorded inference.
5. Hide `.env.local`, terminal history and account details before recording.

## 0:00–0:20 — Problem

“AgentGuard asks a different question from an uptime monitor: can my agent
still complete its task after a tool changes? A 200 response and an unchanged
schema do not guarantee the same business outcome.”

Show the compatibility workspace, synthetic fixture label and frozen agent.

## 0:20–0:55 — The contract bug and fix

Select the declared-type fixture. Show the contract diff from numeric cents
to decimal strings. Explain that the old implementation inferred both schema
literals as JavaScript strings and could miss the change. Now show the exact
declared type change and its classification.

## 0:55–1:35 — Test what the schema cannot tell you

Select “Same schema, different units”, run the **clearly labeled simulation**,
and select the pending EUR task. The contract is unchanged, but the same
frozen adapter now reports 0.61 instead of 61.00. Show the paired tool results,
the exact expected/actual amount assertion, preserved pending status, and
the evidence-backed lookup check. No real refunds occurred.

## 1:35–2:15 — Genuine NVIDIA-on-Nebius execution

Show Live Nemotron, the model name, explicit credit approval and actual run
provenance. Show real tool execution and measured outputs/usage. Explain:
“Nemotron runs on Nebius Token Factory. The assertions run deterministically
in AgentGuard. The model does not grade itself.” Use the observed verdict,
even if it differs from the deterministic adapter's failure.

## 2:15–2:35 — Developer workflow

Show a passing additive change, the custom contract playground and JSON export.
Explain that a developer can inspect both contract drift and task regressions
before accepting a dependency update. Demonstrate only the bounded refund suite;
do not imply arbitrary production agent replay is already supported.

## 2:35–2:45 — Attribution and close

“We extended an existing monitoring project during the hackathon with the
MCP fix, task runner, tests, Nemotron integration and compatibility workspace.
The repo includes MIT licensing, setup, baseline attribution and limitations.”

Show repository URL and the README. No unlicensed music or third-party artwork.
