# Local-demo safety and release gates

This is a local-first hackathon extension, not a production security certificate.

## New compatibility workspace

- No Supabase account or service-role database access is required.
- Tools are fixed, synthetic and read-only. No browser-supplied code, arbitrary
  URLs or executable instructions are accepted by the task runner.
- Contract playground validates bounded JSON tool arrays; it does not invoke
  the pasted tools. Contracts are not persisted.
- Nebius credentials are read server-side only. The model destination uses an
  explicit HTTPS hostname/path allowlist; no user-supplied inference URL is accepted.
- Live execution requires local environment opt-in, a configured key and
  per-run consent. The live web action rejects production unconditionally.
- Calls/steps, output tokens, time, fixture lookup and concurrent suite starts
  are bounded. This does not constitute a provider-enforced monetary budget;
  set a credit limit in the provider account as well.
- Reports export only synthetic inputs, observable traces, verdicts and usage.
  Hidden reasoning, credentials, upstream request bodies and headers are not exported.
- Passing these seven assertions does not prove all behavior is safe.

## Existing application limitations preserved

The original public health-check has no distributed rate limiter. Its SSRF
guard still has a documented DNS-rebinding TOCTOU residual risk. Do not use
production dependencies during local evaluation. The dev-only private-network
bypass is not needed by the compatibility workspace; do not enable it there.
Tests exercise it only against ephemeral local fixture servers and confirm
it cannot bypass production blocking.

The authenticated dashboard keeps the session-scoped Supabase client and RLS.
No new use of the service-role client was added, and no SQL was applied.

## Before public exposure

Ask the owner first. Review network isolation/DNS pinning, request rate and
payload limits, authentication/authorization, distributed spend quotas,
provider secret scoping, retention/redaction, dependency advisories, and
whether existing anonymous probing routes should be disabled. The local
in-memory cooldown is not sufficient for a public, multi-instance service.
Do not remove the live production guard just to make a deployment work.
