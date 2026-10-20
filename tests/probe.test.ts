import { createServer, type Server } from "node:http";
import { afterEach, expect, it, vi } from "vitest";
import { probeMcp } from "@/lib/probe";
import { compareMcpSnapshots, snapshotMcpTools } from "@/lib/mcp-contract";
import { safeFetch, validateUrl } from "@/lib/ssrf";

let server: Server | undefined;
afterEach(async () => {
  vi.unstubAllEnvs();
  if (server)
    await new Promise<void>((resolve) => {
      server!.closeAllConnections();
      server!.close(() => resolve());
    });
  server = undefined;
});

async function serve(repeatCursor = false): Promise<string> {
  server = createServer(async (req, res) => {
    if (req.method !== "POST") {
      res.writeHead(405).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const rpc = JSON.parse(body) as {
      id?: string | number;
      method: string;
      params?: { cursor?: string; protocolVersion?: string };
    };
    if (rpc.id === undefined) {
      res.writeHead(202).end();
      return;
    }
    const result =
      rpc.method === "initialize"
        ? {
            protocolVersion: rpc.params?.protocolVersion,
            capabilities: { tools: {} },
            serverInfo: { name: "test-fixture", version: "1" },
          }
        : {
            tools: [
              {
                name: rpc.params?.cursor ? "get_refund" : "lookup_customer",
                inputSchema: {
                  type: "object",
                  properties: { amount: { type: "string" } },
                },
              },
            ],
            ...(!rpc.params?.cursor || repeatCursor
              ? { nextCursor: "page-2" }
              : {}),
          };
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: rpc.id, result }));
  });
  await new Promise<void>((resolve) => server!.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("No test server port");
  return `http://127.0.0.1:${address.port}/mcp`;
}

it("probes paginated MCP tools through the real SDK and guarded HTTP transport", async () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("ALLOW_PRIVATE_NETWORK_FETCH", "true");
  const result = await probeMcp(await serve());
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error);
  expect(
    result.schema["/tools/get_refund/inputSchema/properties/amount/type"],
  ).toBe('"string"');
  expect(result.schema["/tools/lookup_customer"]).toBe("{}");
  const baseline = snapshotMcpTools([
    {
      name: "get_refund",
      inputSchema: {
        type: "object",
        properties: { amount: { type: "number" } },
      },
    },
  ]);
  expect(compareMcpSnapshots(baseline, result.schema).verdict).toBe("breaking");
});

it("rejects a repeated pagination cursor rather than silently truncating the catalog", async () => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("ALLOW_PRIVATE_NETWORK_FETCH", "true");
  expect(await probeMcp(await serve(true))).toMatchObject({
    ok: false,
    error: expect.stringContaining("pagination"),
  });
});

it("keeps private networks blocked in production even when the local bypass flag is set", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("ALLOW_PRIVATE_NETWORK_FETCH", "true");
  expect(await safeFetch("http://127.0.0.1:9999/")).toMatchObject({
    ok: false,
    reason: expect.stringContaining("loopback"),
  });
});
it("rejects credentialed and non-HTTP URLs", () => {
  expect(validateUrl("file:///etc/passwd").ok).toBe(false);
  expect(validateUrl("https://user:secret@example.com/").ok).toBe(false);
});
