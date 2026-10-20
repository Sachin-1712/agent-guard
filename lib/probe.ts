import { safeFetch } from "@/lib/ssrf";
import { inferSchema, fingerprint, parseJson, type JsonValue, type SchemaMap } from "@/lib/schema";
import { snapshotMcpTools, fingerprintMcpSnapshot, type McpToolContract } from "@/lib/mcp-contract";

export type MonitorType = "rest" | "mcp";

export type ProbeSuccess = {
  ok: true;
  schema: SchemaMap;
  hash: string;
  fieldCount: number;
  httpStatus: number | null;
  latencyMs: number;
};
export type ProbeFailure = {
  ok: false;
  error: string;
  httpStatus: number | null;
  latencyMs: number | null;
};
export type ProbeResult = ProbeSuccess | ProbeFailure;

function summarize(value: JsonValue, httpStatus: number | null, latencyMs: number): ProbeSuccess {
  const schema = inferSchema(value);
  return {
    ok: true,
    schema,
    hash: fingerprint(schema),
    fieldCount: Object.keys(schema).length,
    httpStatus,
    latencyMs,
  };
}

/** Fetches a JSON endpoint and infers its structural schema. */
export async function probeRest(url: string): Promise<ProbeResult> {
  const result = await safeFetch(url, { headers: { accept: "application/json" } });
  if (!result.ok) {
    return { ok: false, error: result.reason, httpStatus: null, latencyMs: null };
  }

  const { response, body, latencyMs } = result;
  if (!response.ok) {
    return {
      ok: false,
      error: `Endpoint returned HTTP ${response.status}.`,
      httpStatus: response.status,
      latencyMs,
    };
  }

  const parsed = parseJson(body);
  if (!parsed.ok) {
    return { ok: false, error: parsed.reason, httpStatus: response.status, latencyMs };
  }

  return summarize(parsed.value, response.status, latencyMs);
}

/**
 * Connects to a remote MCP server and fingerprints its advertised tools.
 *
 * EXPERIMENTAL. Works against servers exposing Streamable HTTP without auth.
 * The SDK is imported lazily so its dependency tree stays out of the REST
 * path, and it is handed our SSRF-guarded fetch so every MCP request — the
 * initialize handshake included — gets the same protection as REST.
 */
export async function probeMcp(url: string): Promise<ProbeResult> {
  const startedAt = Date.now();

  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StreamableHTTPClientTransport } = await import(
    "@modelcontextprotocol/sdk/client/streamableHttp.js"
  );

  const guardedFetch: typeof fetch = async (input, init) => {
    const target = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const result = await safeFetch(target, init as RequestInit);
    if (!result.ok) throw new Error(result.reason);
    // safeFetch has already drained the body, so hand back an equivalent
    // response the SDK can read itself.
    return new Response(result.body, {
      status: result.response.status,
      statusText: result.response.statusText,
      headers: result.response.headers,
    });
  };

  const client = new Client({ name: "agentguard", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(url), { fetch: guardedFetch });

  try {
    await client.connect(transport);
    const tools: McpToolContract[] = [];
    const cursors = new Set<string>();
    let cursor: string | undefined;
    for (let page = 0; page < 20; page++) {
      const result = await client.listTools(cursor ? { cursor } : undefined);
      tools.push(...result.tools.map((tool) => ({
        name: tool.name, description: tool.description,
        inputSchema: tool.inputSchema as Record<string, JsonValue>,
        outputSchema: tool.outputSchema as Record<string, JsonValue> | undefined,
        annotations: tool.annotations as Record<string, JsonValue> | undefined,
      })));
      if (tools.length > 200) throw new Error("MCP snapshot exceeds 200 tools.");
      cursor = result.nextCursor;
      if (!cursor) break;
      if (cursors.has(cursor) || page === 19) throw new Error("MCP pagination exceeded bounds or repeated a cursor.");
      cursors.add(cursor);
    }
    const schema = snapshotMcpTools(tools);
    return { ok: true, schema, hash: fingerprintMcpSnapshot(schema), fieldCount: Object.keys(schema).length - 1,
      httpStatus: null, latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "MCP connection failed.",
      httpStatus: null,
      latencyMs: Date.now() - startedAt,
    };
  } finally {
    await client.close().catch(() => {});
  }
}

export function runProbe(type: MonitorType, url: string): Promise<ProbeResult> {
  return type === "mcp" ? probeMcp(url) : probeRest(url);
}
