// Every knob that affects what the probe sends or how much, in one place, so
// the method section of the report can quote it verbatim.

export const PROBE_VERSION = "0.1.0";

export const REPO_URL = "https://github.com/Sachin-1712/agent-guard";

/** Sent on every HTTP request. Names the project and links the repo. */
export const USER_AGENT = `AgentGuard-MCP-Census/${PROBE_VERSION} (+${REPO_URL}; read-only research probe, one session per server per day)`;

/** clientInfo sent in the MCP initialize request. */
export const CLIENT_INFO = { name: "agentguard-mcp-census", version: PROBE_VERSION };

/** Per HTTP request. */
export const REQUEST_TIMEOUT_MS = 20_000;

/** Whole session with one server: connect + tools/list + close. */
export const SERVER_DEADLINE_MS = 60_000;

/** tools/list pages followed per server (cursor pagination). */
export const MAX_TOOL_PAGES = 5;

/** Redirect hops followed, each re-checked against the SSRF guard. */
export const MAX_REDIRECTS = 3;

/** Different hosts probed at once. Servers on the SAME host never overlap. */
export const HOST_CONCURRENCY = 6;

/** Pause between two servers that share a host. */
export const SAME_HOST_GAP_MS = 2_000;

/** Max characters of an error message kept in the dataset. */
export const MAX_ERROR_CHARS = 300;
