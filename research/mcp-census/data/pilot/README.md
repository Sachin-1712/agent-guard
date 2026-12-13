# Pilot runs (excluded from the study)

Two manual runs on 2026-12-13 were used to shake out probe bugs before the
14-day window opened. Neither is used in the analysis. The runner only reads
`data/*.jsonl`, so nothing in this folder affects which servers are probed or
skipped. Both run summaries are in `runs.jsonl`.

## Run 1 (`2026-12-13-run1.jsonl`, probe v0.1.0)

Review found:

1. Cloudflare bot challenges (HTTP 403, "Just a moment…") were classified as
   `auth_required`. That would have dropped 4 servers from the sample for good.
2. A request sent with no response (timeout, reset) was missing from `requests[]`.
3. A TLS failure wrapped inside an SSE error was labelled `connection_error`.
4. The 20 s per-request timeout was shorter than the official SDK's default
   of 60 s. One free-tier server timed out, most likely during a cold start.

All four were fixed in v0.2.0.

## Run 2 (`2026-12-13-run2.jsonl`, probe v0.2.0)

Confirmed fixes 1–3 on real data: 4 servers are now `bot_challenge`, failed
requests carry an error code, and the TLS failure is `tls_error`.

It also found one more bug: when the SDK's own 60 s request timeout fired
(JSON-RPC error -32001), the result was labelled `protocol_error` instead of
`timeout`. Fixed in v0.3.0, the version the study runs on.

Run 2 also served as a determinism check. All 116 servers that worked in
both runs, 5 minutes apart, produced identical tool-list hashes.
