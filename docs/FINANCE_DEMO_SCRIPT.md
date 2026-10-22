# Three-minute AgentGuard Finance demo

Record the actual app, not slides of imagined results. Public video ≤3 minutes.

**0:00–0:25 — Problem and scope.** “A refund tool still returns a number. But
does that number still mean cents? AgentGuard Finance tests whether an agent
still calculates the right refund and follows approval rules after a change.”
Show Northstar Goods, synthetic-money banner, no compliance claim.

**0:25–1:05 — Guided unit regression.** Label execution OFFLINE fault control.
Run guided sample. Show unchanged tool contract, baseline 5,000 minor units and
candidate 50, failed amount/balance assertions and equivalent starting hashes.
Expand actual tool calls. Explain that this candidate is intentionally faulty,
not a fabricated Nemotron answer.

**1:05–1:40 — Approval and duplicate attempts.** Run full approval suite, inspect
above-threshold/no-approval fixture. Show explicit expected rule. Run duplicate
guided sample, show two attempts versus one ledger effect; simulator blocked
the second effect, but retry behaviour still fails. Mention 27 fixtures and
integer-code assertions, no LLM judge.

**1:40–2:15 — Genuine Nemotron evidence (requires separate verification).**
Before recording, configure the local key and consent to one bounded live pair.
Show actual model ID, observable tools and verdict—even if candidate passes.
Explain direct Nebius Token Factory use and NVIDIA Nemotron. Do not show keys or
private reasoning. If live verification is unavailable, explicitly say so and
do not claim the offline demo meets the runtime requirement. Complete genuine
Nebius use before submitting.

**2:15–2:45 — Review and evidence.** Save needs-changes notes, export JSON/HTML,
show versions, policy/fixture definitions, observations and reviewer history.
Disposition cannot rewrite assertions or authorize a refund.

**2:45–2:55 — Attribution and close.** Existing AgentGuard monitored REST/MCP;
Finance adds stateful task-level refund evaluation and evidence. MIT repository
and README setup; local synthetic slice, not a bank or certification service.

Submission still needs an approved hosted demo/test-build URL, public repository
with these changes, public YouTube video, genuine live use and platform feedback.
Do not publish or deploy without owner approval.
