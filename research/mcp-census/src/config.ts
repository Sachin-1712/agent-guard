// Every knob that affects what the probe sends or how much, in one place, so
// the method section of the report can quote it verbatim.

export const PROBE_VERSION = "0.4.0";

export const REPO_URL = "https://github.com/Sachin-1712/agent-guard";

/** Sent on every HTTP request. Names the project and links the repo. */
export const USER_AGENT = `AgentGuard-MCP-Census/${PROBE_VERSION} (+${REPO_URL}; read-only research probe, one session per server per day)`;

/** clientInfo sent in the MCP initialize request. */
export const CLIENT_INFO = { name: "agentguard-mcp-census", version: PROBE_VERSION };

/**
 * Per HTTP request. Matches the official SDK's default request timeout
 * (DEFAULT_REQUEST_TIMEOUT_MSEC = 60000), so a server only counts as timed
 * out if a stock MCP client would also have given up. Free-tier hosts that
 * sleep and cold-start in under a minute are therefore NOT counted as down.
 */
export const REQUEST_TIMEOUT_MS = 60_000;

/** Whole session with one server: connect + tools/list + close. */
export const SERVER_DEADLINE_MS = 120_000;

/** tools/list pages followed per server (cursor pagination). */
export const MAX_TOOL_PAGES = 5;

/** Redirect hops followed, each re-checked against the SSRF guard. */
export const MAX_REDIRECTS = 3;

/** Different hosts probed at once. Servers on the SAME host never overlap. */
export const HOST_CONCURRENCY = 6;

/** Pause between two servers that share a host. */
export const SAME_HOST_GAP_MS = 2_000;

/**
 * Node's per-address connect attempt timeout when a host has several
 * addresses ("happy eyeballs"). Node's default is 250 ms, and when every
 * attempt exceeds it the connection fails with ETIMEDOUT in well under a
 * second, even for a healthy server that is simply far away. A pilot run
 * recorded exactly that, so the probe raises it. Undici's overall 10 s
 * connect timeout still applies.
 */
export const CONNECT_ATTEMPT_TIMEOUT_MS = 5_000;

/** Max characters of an error message kept in the dataset. */
export const MAX_ERROR_CHARS = 300;
