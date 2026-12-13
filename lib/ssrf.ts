import { lookup } from "node:dns/promises";

// Guards every outbound fetch of a user-supplied URL. Two layers:
//   1. the URL itself (protocol, embedded credentials)
//   2. the IP addresses the hostname actually resolves to
// Redirects are followed manually so each hop gets the same treatment.

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
const MAX_BYTES = 2 * 1024 * 1024;

export type UrlRejection = { ok: false; reason: string };
export type FetchOk = {
  ok: true;
  response: Response;
  body: string;
  latencyMs: number;
  finalUrl: string;
};
export type SafeFetchResult = FetchOk | UrlRejection;

// Local/dev only: lets the demo endpoint on localhost be monitored. Cannot be
// switched on in a production build, regardless of how the env var is set.
function privateNetworkAllowed(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.ALLOW_PRIVATE_NETWORK_FETCH === "true"
  );
}

function ipv4Blocked(ip: string): string | null {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) {
    return "unparseable IPv4 address";
  }
  const [a, b] = parts;
  if (a === 0) return "unspecified range 0.0.0.0/8";
  if (a === 10) return "private range 10.0.0.0/8";
  if (a === 127) return "loopback range 127.0.0.0/8";
  if (a === 169 && b === 254) return "link-local range 169.254.0.0/16 (cloud metadata)";
  if (a === 172 && b >= 16 && b <= 31) return "private range 172.16.0.0/12";
  if (a === 192 && b === 168) return "private range 192.168.0.0/16";
  if (a === 192 && parts[1] === 0 && parts[2] === 0) return "IETF protocol range 192.0.0.0/24";
  if (a === 100 && b >= 64 && b <= 127) return "carrier-grade NAT range 100.64.0.0/10";
  if (a === 198 && (b === 18 || b === 19)) return "benchmarking range 198.18.0.0/15";
  if (a >= 224 && a <= 239) return "multicast range 224.0.0.0/4";
  if (a >= 240) return "reserved range 240.0.0.0/4";
  return null;
}

function ipv6Blocked(raw: string): string | null {
  const ip = raw.toLowerCase().split("%")[0];

  // IPv4-mapped (::ffff:10.0.0.1) and IPv4-compatible forms: unwrap and
  // re-check as IPv4 so they can't be used to smuggle a private address.
  const mapped = ip.match(/^::(?:ffff:)?(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return ipv4Blocked(mapped[1]);
  const mappedHex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const high = parseInt(mappedHex[1], 16);
    const low = parseInt(mappedHex[2], 16);
    return ipv4Blocked(
      [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".")
    );
  }

  if (ip === "::" ) return "unspecified address ::";
  if (ip === "::1") return "IPv6 loopback ::1";
  const head = parseInt(ip.split(":")[0] || "0", 16);
  if ((head & 0xfe00) === 0xfc00) return "IPv6 unique local range fc00::/7";
  if ((head & 0xffc0) === 0xfe80) return "IPv6 link-local range fe80::/10";
  if ((head & 0xff00) === 0xff00) return "IPv6 multicast range ff00::/8";
  return null;
}

function addressBlocked(ip: string, family: number): string | null {
  return family === 6 ? ipv6Blocked(ip) : ipv4Blocked(ip);
}

/** Validates shape only — no DNS. Exported for the create-monitor form. */
export function validateUrl(raw: string): { ok: true; url: URL } | UrlRejection {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, reason: "That is not a valid URL." };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: `Protocol ${url.protocol} is not allowed. Use http or https.` };
  }
  if (url.username || url.password) {
    return { ok: false, reason: "URLs with embedded credentials are not allowed." };
  }
  return { ok: true, url };
}

/** Resolves the hostname and rejects if ANY returned address is internal. */
export async function assertPublicHost(url: URL): Promise<UrlRejection | null> {
  if (privateNetworkAllowed()) return null;

  // URL.hostname keeps the brackets on IPv6 literals; DNS cannot resolve
  // "[::1]", so strip them and let lookup() pass the literal straight through.
  const host = url.hostname.replace(/^\[/, "").replace(/\]$/, "");

  let addresses: { address: string; family: number }[];
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    return { ok: false, reason: `Could not resolve host ${url.hostname}.` };
  }
  if (addresses.length === 0) {
    return { ok: false, reason: `Host ${url.hostname} did not resolve to any address.` };
  }
  for (const { address, family } of addresses) {
    const blocked = addressBlocked(address, family);
    if (blocked) {
      return {
        ok: false,
        reason: `Host ${url.hostname} resolves to ${address}, which is in the ${blocked}.`,
      };
    }
  }
  return null;
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let out = "";
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new Error(`Response exceeded the ${MAX_BYTES / 1024 / 1024}MB limit.`);
    }
    out += decoder.decode(value, { stream: true });
  }
  return out + decoder.decode();
}

/**
 * SSRF-guarded fetch. Every redirect hop is re-validated, so a public URL
 * cannot bounce the request to an internal address.
 *
 * Known residual risk: a DNS rebind between assertPublicHost() and the socket
 * connect (TOCTOU) is not closed here. Closing it requires pinning the
 * connection to the validated IP via a custom undici agent — see
 * docs/product-context.md.
 */
export async function safeFetch(
  raw: string,
  init: RequestInit = {}
): Promise<SafeFetchResult> {
  let current = raw;
  const startedAt = Date.now();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = validateUrl(current);
    if (!validated.ok) return validated;

    const blocked = await assertPublicHost(validated.url);
    if (blocked) return blocked;

    let response: Response;
    try {
      response = await fetch(validated.url, {
        ...init,
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { "user-agent": "AgentGuard/0.1 (+https://agentguard.dev)", ...init.headers },
      });
    } catch (error) {
      const message =
        error instanceof Error && error.name === "TimeoutError"
          ? `Request timed out after ${TIMEOUT_MS / 1000}s.`
          : error instanceof Error
            ? error.message
            : "Request failed.";
      return { ok: false, reason: message };
    }

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, validated.url).toString();
      continue;
    }

    try {
      const body = await readCapped(response);
      return {
        ok: true,
        response,
        body,
        latencyMs: Date.now() - startedAt,
        finalUrl: validated.url.toString(),
      };
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : "Could not read response body.",
      };
    }
  }

  return { ok: false, reason: `More than ${MAX_REDIRECTS} redirects.` };
}
