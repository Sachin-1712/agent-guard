# Pilot run (excluded from the study)

`2026-12-13.jsonl` is a one-off pilot run with probe v0.1.0. Reviewing it
found three probe bugs, all fixed in v0.2.0 before the study window opened:

1. Cloudflare bot challenges (HTTP 403, "Just a moment…") were classified
   as `auth_required`. That would have dropped 4 servers from the sample for
   good. They are now `bot_challenge`, and those servers stay in.
2. A request sent with no response (timeout, reset) was missing from
   `requests[]`. It is now logged with `status: null` and an error code.
3. A TLS failure wrapped inside an SSE error was labelled
   `connection_error`. It is now `tls_error`.

The per-request timeout also went from 20 s to 60 s, the official SDK's
default, after one free-tier server timed out at 20 s, most likely during a
cold start.

The runner only reads `data/*.jsonl`, so nothing in this folder affects
which servers are probed or skipped. The pilot is kept for transparency and
is not used in the analysis.
