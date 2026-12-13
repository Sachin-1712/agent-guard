import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import { assertPublicHost, validateUrl } from "../../../lib/ssrf.ts";
import {
  CLIENT_INFO,
  MAX_ERROR_CHARS,
  MAX_REDIRECTS,
  MAX_TOOL_PAGES,
  REQUEST_TIMEOUT_MS,
  SERVER_DEADLINE_MS,
  USER_AGENT,
} from "./config.ts";
import { fingerprintTool, toolListHash, type Json, type ToolDefinition, type ToolFingerprint } from "./hash.ts";

// One probe = one MCP session with one server:
//   initialize -> notifications/initialized -> tools/list (paginated) -> close
// tools/call is never sent. No retries. No auth is attempted: a 401/403 is
// recorded as auth_required and the session ends there.

export type Transport_ = "streamable-http" | "sse";

export type Outcome =
  | "ok"
  | "auth_required"
  | "bot_challenge"
  | "rate_limited"
  | "http_error"
  | "timeout"
  | "dns_error"
  | "tls_error"
  | "connection_error"
  | "blocked_address"
  | "protocol_error"
  | "tools_list_error";

export type RequestLogEntry = {
  /** JSON-RPC method, or the HTTP verb for non-RPC requests. */
  method: string;
  status: number | null;
  /** ms from probe start to request start */
  at_ms: number;
  /** ms to response headers (SSE bodies stream after this) */
  ms: number;
  /** true when the probe answered locally without sending anything */
  suppressed?: boolean;
  /** set when the request was sent but no response arrived */
  error?: string;
  /** the response was a bot-protection challenge (e.g. cf-mitigated: challenge) */
  challenge?: boolean;
};

export type ProbeResult = {
  outcome: Outcome;
  /** Furthest step reached: connect | initialize | tools_list | done */
  stage: "connect" | "initialize" | "tools_list" | "done";
  /** Got at least one HTTP response from the server, of any status. */
  reachable: boolean;
  /** initialize completed. */
  initialized: boolean;
  http_status: number | null;
  error: string | null;
  /** initialize request sent -> initialize result received and processed. */
  init_ms: number | null;
  list_ms: number | null;
  total_ms: number;
  protocol_version: string | null;
  server_name: string | null;
  server_version: string | null;
  capabilities: string[] | null;
  tool_count: number | null;
  tools_list_hash: string | null;
  tools: ToolFingerprint[] | null;
  tool_pages: number | null;
  tools_truncated: boolean | null;
  requests: RequestLogEntry[];
  /** Raw tool definitions, for the content-addressed blob store. Not written to JSONL. */
  rawTools: ToolDefinition[] | null;
};

class GuardError extends Error {
  readonly kind: "blocked_address" | "dns_error";
  constructor(kind: "blocked_address" | "dns_error", message: string) {
    super(message);
    this.kind = kind;
  }
}

function rpcMethod(init: RequestInit | undefined): string {
  const verb = (init?.method ?? "GET").toUpperCase();
  if (typeof init?.body !== "string") return verb;
  try {
    const parsed: unknown = JSON.parse(init.body);
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    if (first && typeof first === "object" && "method" in first && typeof first.method === "string") {
      return first.method;
    }
  } catch {
    // not JSON; fall through
  }
  return verb;
}

/**
 * fetch() for the SDK transports. Adds the User-Agent and a per-request
 * timeout, re-checks every hop against the SSRF guard (DNS included), logs
 * each request, and suppresses the optional standalone GET stream that the
 * Streamable HTTP transport opens after initialize — answering it locally
 * with 405, which the spec defines as "server offers no stream". That keeps
 * the request count to what the measurement actually needs.
 */
function instrumentedFetch(transport: Transport_, t0: number, log: RequestLogEntry[], deadline: AbortSignal) {
  return async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const method = rpcMethod(init);
    const at = performance.now() - t0;

    if (transport === "streamable-http" && (init?.method ?? "GET").toUpperCase() === "GET") {
      log.push({ method: "GET", status: 405, at_ms: Math.round(at), ms: 0, suppressed: true });
      return new Response(null, { status: 405 });
    }

    let current = input.toString();
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const validated = validateUrl(current);
      if (!validated.ok) throw new GuardError("blocked_address", validated.reason);
      const rejection = await assertPublicHost(validated.url);
      if (rejection) {
        const kind = /could not resolve|did not resolve/i.test(rejection.reason) ? "dns_error" : "blocked_address";
        throw new GuardError(kind, rejection.reason);
      }

      const headers = new Headers(init?.headers);
      headers.set("user-agent", USER_AGENT);
      const signals = [deadline, AbortSignal.timeout(REQUEST_TIMEOUT_MS)];
      if (init?.signal) signals.push(init.signal);

      const started = performance.now();
      let response: Response;
      try {
        response = await fetch(validated.url, {
          ...init,
          headers,
          redirect: "manual",
          signal: AbortSignal.any(signals),
        });
      } catch (error) {
        // Sent, but no response: still part of the audit trail.
        log.push({
          method,
          status: null,
          at_ms: Math.round(started - t0),
          ms: Math.round(performance.now() - started),
          error: errorCode(error) ?? (error instanceof Error ? error.name : "error"),
        });
        throw error;
      }
      const entry: RequestLogEntry = {
        method,
        status: response.status,
        at_ms: Math.round(started - t0),
        ms: Math.round(performance.now() - started),
      };
      if (response.headers.get("cf-mitigated") === "challenge") entry.challenge = true;
      log.push(entry);

      const location = response.headers.get("location");
      const verb = (init?.method ?? "GET").toUpperCase();
      // Only follow redirects that keep the method and body intact.
      const followable = response.status === 307 || response.status === 308 || verb === "GET";
      if (response.status >= 300 && response.status < 400 && location && followable) {
        current = new URL(location, validated.url).toString();
        continue;
      }
      return response;
    }
    throw new Error(`More than ${MAX_REDIRECTS} redirects.`);
  };
}

function errorCode(error: unknown): string | undefined {
  let e: unknown = error;
  for (let depth = 0; depth < 5 && e; depth++) {
    if (typeof e === "object" && e !== null && "code" in e && typeof e.code === "string") return e.code;
    e = typeof e === "object" && e !== null && "cause" in e ? e.cause : undefined;
  }
  return undefined;
}

function errorText(error: unknown): string {
  const parts: string[] = [];
  let e: unknown = error;
  for (let depth = 0; depth < 3 && e; depth++) {
    if (e instanceof Error) parts.push(e.message);
    else parts.push(String(e));
    e = typeof e === "object" && e !== null && "cause" in e ? e.cause : undefined;
  }
  return parts.join(" <- ").slice(0, MAX_ERROR_CHARS);
}

const TLS_CODES = /^(CERT_|ERR_TLS|ERR_SSL|DEPTH_ZERO|SELF_SIGNED|UNABLE_TO_|HOSTNAME_MISMATCH|ERR_CERT)/;
// Some transports wrap the TLS error in a message without keeping its code.
const TLS_TEXT = /SSL routines|tlsv1 alert|certificate|altnames|ERR_SSL_/i;
// Bot-protection interstitials, which are not an auth requirement.
const CHALLENGE_TEXT = /<title>Just a moment\.\.\.<\/title>|challenge-platform|cf-chl-/i;

export function classify(
  error: unknown,
  lastStatus: number | null,
  stage: ProbeResult["stage"],
  challenged = false,
): Outcome {
  if (error instanceof GuardError) return error.kind;
  const name = error instanceof Error ? error.name : "";
  const code = errorCode(error) ?? "";
  if (name === "TimeoutError" || name === "AbortError" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT") {
    return "timeout";
  }
  // The SDK's own request timeout surfaces as JSON-RPC error -32001.
  const rpcCode =
    typeof error === "object" && error !== null && "code" in error && typeof error.code === "number"
      ? error.code
      : undefined;
  if (rpcCode === -32001) return "timeout";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "dns_error";
  const text = errorText(error);
  if (TLS_CODES.test(code) || (lastStatus === null && TLS_TEXT.test(text))) return "tls_error";
  if (challenged || (lastStatus === 403 && CHALLENGE_TEXT.test(text))) return "bot_challenge";
  if (lastStatus === 401 || lastStatus === 403) return "auth_required";
  if (lastStatus === 429) return "rate_limited";
  if (lastStatus !== null && lastStatus >= 400) return stage === "tools_list" ? "tools_list_error" : "http_error";
  if (/^(ECONN|EPIPE|EHOSTUNREACH|ENETUNREACH|UND_ERR)/.test(code) || /fetch failed/i.test(text)) {
    return "connection_error";
  }
  return stage === "tools_list" ? "tools_list_error" : "protocol_error";
}

function withDeadline<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      (e) => {
        signal.removeEventListener("abort", onAbort);
        reject(e);
      },
    );
  });
}

export async function probeServer(url: string, transportType: Transport_): Promise<ProbeResult> {
  const t0 = performance.now();
  const log: RequestLogEntry[] = [];
  const deadline = AbortSignal.timeout(SERVER_DEADLINE_MS);
  const fetchFn = instrumentedFetch(transportType, t0, log, deadline);

  const result: ProbeResult = {
    outcome: "protocol_error",
    stage: "connect",
    reachable: false,
    initialized: false,
    http_status: null,
    error: null,
    init_ms: null,
    list_ms: null,
    total_ms: 0,
    protocol_version: null,
    server_name: null,
    server_version: null,
    capabilities: null,
    tool_count: null,
    tools_list_hash: null,
    tools: null,
    tool_pages: null,
    tools_truncated: null,
    requests: log,
    rawTools: null,
  };

  const transport =
    transportType === "sse"
      ? new SSEClientTransport(new URL(url), { fetch: fetchFn })
      : new StreamableHTTPClientTransport(new URL(url), { fetch: fetchFn });

  // The client tells the transport which version was negotiated; listen in.
  const originalSet = transport.setProtocolVersion?.bind(transport);
  (transport as Transport).setProtocolVersion = (version: string) => {
    result.protocol_version = version;
    originalSet?.(version);
  };

  const client = new Client(CLIENT_INFO, { capabilities: {} });
  // Transport-level errors (e.g. a failed SSE stream) are surfaced through the
  // awaited calls below; this only stops them from becoming unhandled events.
  client.onerror = () => {};

  try {
    result.stage = "initialize";
    await withDeadline(client.connect(transport), deadline);
    result.initialized = true;

    const initReq = log.find((r) => r.method === "initialize");
    const initDone = log.find((r) => r.method === "notifications/initialized");
    if (initReq && initDone) result.init_ms = initDone.at_ms - initReq.at_ms;

    const info = client.getServerVersion();
    result.server_name = info?.name ?? null;
    result.server_version = info?.version ?? null;
    const caps = client.getServerCapabilities() ?? {};
    result.capabilities = Object.keys(caps).sort();

    if (caps.tools) {
      result.stage = "tools_list";
      const started = performance.now();
      const tools: ToolDefinition[] = [];
      let cursor: string | undefined;
      let pages = 0;
      do {
        const page = await withDeadline(client.listTools(cursor ? { cursor } : undefined), deadline);
        pages++;
        for (const t of page.tools) {
          tools.push({
            name: t.name,
            description: t.description,
            inputSchema: t.inputSchema as Json,
            outputSchema: t.outputSchema as Json | undefined,
          });
        }
        cursor = page.nextCursor;
      } while (cursor && pages < MAX_TOOL_PAGES);
      result.list_ms = Math.round(performance.now() - started);
      result.tool_pages = pages;
      result.tools_truncated = Boolean(cursor);
      result.rawTools = tools;
      result.tools = tools.map(fingerprintTool).sort((a, b) => a.name.localeCompare(b.name));
      result.tool_count = tools.length;
      result.tools_list_hash = toolListHash(result.tools);
    } else {
      result.tool_count = 0;
    }

    result.stage = "done";
    result.outcome = "ok";
  } catch (error) {
    const last = [...log].reverse().find((r) => !r.suppressed && r.status !== null);
    const lastStatus = last?.status ?? null;
    result.http_status = lastStatus !== null && lastStatus >= 400 ? lastStatus : null;
    result.outcome = classify(error, result.http_status, result.stage, Boolean(last?.challenge));
    result.error = errorText(error);
  } finally {
    // Politely end the session (DELETE) if the server issued one.
    if (transport instanceof StreamableHTTPClientTransport && transport.sessionId) {
      await transport.terminateSession().catch(() => {});
    }
    await client.close().catch(() => {});
  }

  result.reachable = log.some((r) => !r.suppressed && r.status !== null);
  result.total_ms = Math.round(performance.now() - t0);
  return result;
}
