// End-to-end test of probeServer against MCP servers running on localhost.
// Never touches the network: the SSRF guard's dev-only private-network switch
// is turned on for this file only, so 127.0.0.1 is reachable.
process.env.ALLOW_PRIVATE_NETWORK_FETCH = "true";

import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server as HttpServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { USER_AGENT } from "../src/config.ts";
import { McpError } from "@modelcontextprotocol/sdk/types.js";
import { classify, probeServer } from "../src/probe.ts";

const TOOLS = [
  {
    name: "search",
    description: "Search things.",
    inputSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] },
  },
  { name: "ping", inputSchema: { type: "object", properties: {} } },
];

let toolCalls = 0;
const userAgents: string[] = [];
const methods: string[] = [];

function mcpServer(): Server {
  const server = new Server({ name: "fixture", version: "9.9.9" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async () => {
    toolCalls++;
    return { content: [] };
  });
  return server;
}

const transports = new Map<string, StreamableHTTPServerTransport>();

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const text = Buffer.concat(chunks).toString();
  return text ? JSON.parse(text) : undefined;
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  userAgents.push(String(req.headers["user-agent"]));
  methods.push(req.method ?? "?");

  if (req.url === "/auth") {
    res.writeHead(401, { "www-authenticate": "Bearer" }).end();
    return;
  }
  if (req.url === "/html") {
    res.writeHead(200, { "content-type": "text/html" }).end("<html>not mcp</html>");
    return;
  }
  if (req.url === "/challenge") {
    res.writeHead(403, { "content-type": "text/html", "cf-mitigated": "challenge" }).end("<html></html>");
    return;
  }
  if (req.url === "/challenge-body") {
    res.writeHead(403, { "content-type": "text/html" }).end("<!DOCTYPE html><html><head><title>Just a moment...</title></head></html>");
    return;
  }
  if (req.url === "/forbidden") {
    res.writeHead(403, { "content-type": "application/json" }).end('{"error":"forbidden"}');
    return;
  }
  if (req.url === "/reset") {
    req.socket.destroy();
    return;
  }
  if (req.url === "/slow") {
    return; // never answers
  }

  const body = req.method === "POST" ? await readBody(req) : undefined;
  const sid = req.headers["mcp-session-id"];
  let transport = typeof sid === "string" ? transports.get(sid) : undefined;
  if (!transport) {
    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (id) => {
        transports.set(id, transport!);
      },
    });
    await mcpServer().connect(transport);
  }
  await transport.handleRequest(req, res, body);
}

let http: HttpServer;
let base: string;

before(async () => {
  http = createServer((req, res) => {
    handle(req, res).catch(() => res.writeHead(500).end());
  });
  await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
});

after(() => {
  http.closeAllConnections();
  http.close();
});

test("healthy server: initialize + tools/list, fingerprints, no tool calls", async () => {
  methods.length = 0;
  userAgents.length = 0;
  const r = await probeServer(`${base}/mcp`, "streamable-http");

  assert.equal(r.outcome, "ok", r.error ?? "");
  assert.equal(r.reachable, true);
  assert.equal(r.initialized, true);
  assert.equal(r.server_name, "fixture");
  assert.equal(r.server_version, "9.9.9");
  assert.ok(r.protocol_version, "protocol version captured");
  assert.deepEqual(r.capabilities, ["tools"]);
  assert.equal(r.tool_count, 2);
  assert.deepEqual(r.tools?.map((t) => t.name), ["ping", "search"]);
  assert.match(r.tools_list_hash ?? "", /^[0-9a-f]{64}$/);
  assert.equal(typeof r.init_ms, "number");
  assert.equal(typeof r.list_ms, "number");

  // What actually went over the wire.
  const sent = r.requests.filter((q) => !q.suppressed).map((q) => q.method);
  assert.deepEqual(sent, ["initialize", "notifications/initialized", "tools/list", "DELETE"]);
  assert.ok(r.requests.some((q) => q.suppressed && q.method === "GET"), "standalone GET stream suppressed");
  assert.equal(methods.filter((m) => m === "GET").length, 0, "server never saw a GET");
  assert.equal(toolCalls, 0, "tools/call never sent");
  assert.ok(userAgents.every((ua) => ua === USER_AGENT), "User-Agent on every request");
});

test("two probes of an unchanged server give the same hash", async () => {
  const a = await probeServer(`${base}/mcp`, "streamable-http");
  const b = await probeServer(`${base}/mcp`, "streamable-http");
  assert.equal(a.tools_list_hash, b.tools_list_hash);
});

test("401 is recorded as auth_required and not retried", async () => {
  methods.length = 0;
  const r = await probeServer(`${base}/auth`, "streamable-http");
  assert.equal(r.outcome, "auth_required");
  assert.equal(r.http_status, 401);
  assert.equal(r.reachable, true);
  assert.equal(r.initialized, false);
  assert.equal(methods.length, 1, "exactly one request sent");
});

test("a non-MCP 200 response is a protocol_error", async () => {
  const r = await probeServer(`${base}/html`, "streamable-http");
  assert.equal(r.outcome, "protocol_error");
  assert.equal(r.reachable, true);
  assert.equal(r.initialized, false);
});

test("connection refused is a connection_error and unreachable", async () => {
  const r = await probeServer("http://127.0.0.1:1/mcp", "streamable-http");
  assert.equal(r.outcome, "connection_error");
  assert.equal(r.reachable, false);
});

test("SSRF guard: a private address is blocked before any request is sent", async () => {
  process.env.ALLOW_PRIVATE_NETWORK_FETCH = "false";
  methods.length = 0;
  try {
    const r = await probeServer(`${base}/mcp`, "streamable-http");
    assert.equal(r.outcome, "blocked_address");
    assert.equal(r.reachable, false);
    assert.equal(methods.length, 0, "server received nothing");
  } finally {
    process.env.ALLOW_PRIVATE_NETWORK_FETCH = "true";
  }
});

test("bot-protection challenges are bot_challenge, not auth_required", async () => {
  const byHeader = await probeServer(`${base}/challenge`, "streamable-http");
  assert.equal(byHeader.outcome, "bot_challenge");
  assert.equal(byHeader.requests[0].challenge, true);
  const byBody = await probeServer(`${base}/challenge-body`, "streamable-http");
  assert.equal(byBody.outcome, "bot_challenge");
  const plain403 = await probeServer(`${base}/forbidden`, "streamable-http");
  assert.equal(plain403.outcome, "auth_required");
});

test("a request that gets no response is still in the audit log", async () => {
  const r = await probeServer(`${base}/reset`, "streamable-http");
  assert.equal(r.outcome, "connection_error");
  assert.equal(r.reachable, false);
  assert.equal(r.requests.length, 1);
  assert.equal(r.requests[0].method, "initialize");
  assert.equal(r.requests[0].status, null);
  assert.ok(r.requests[0].error, "error code recorded");
});

test("the SDK's own request timeout (-32001) is classified as timeout", () => {
  assert.equal(classify(new McpError(-32001, "Request timed out"), null, "initialize"), "timeout");
  assert.equal(classify(new McpError(-32601, "Method not found"), null, "tools_list"), "tools_list_error");
});
