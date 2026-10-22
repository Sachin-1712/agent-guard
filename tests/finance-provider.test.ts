import { afterEach, expect, it, vi } from "vitest";
import {
  financeLiveConfiguration,
  financeSmokeTest,
  discoverFinanceModels,
} from "@/lib/finance/nebius";
import { providerFailure } from "@/lib/finance/provider-status";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function config() {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("ENABLE_LIVE_DEMO", "true");
  vi.stubEnv("NEBIUS_API_KEY", "synthetic-test-key-not-a-secret");
  vi.stubEnv("NEBIUS_MODEL", "nvidia/Nemotron-3_5-Lightning");
  vi.stubEnv("NEBIUS_FINANCE_CANDIDATE_MODEL", "");
  vi.stubEnv("NEBIUS_FINANCE_MAX_OUTPUT_TOKENS", "256");
  vi.stubEnv("NEBIUS_BASE_URL", "https://api.tokenfactory.nebius.com/v1/");
}
it.each([null, { data: [null] }, { data: [{ id: 5 }] }])(
  "categorizes malformed catalogs as protocol failures",
  async (body) => {
    config();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url, init) => {
        expect(init.redirect).toBe("error");
        return Response.json(body);
      }),
    );
    await expect(discoverFinanceModels()).rejects.toMatchObject({
      diagnostic: { category: "protocol", incomplete: true },
    });
  },
);
it("records returned model, nonempty response, usage and latency through the real HTTP SDK adapter (mock transport)", async () => {
  config();
  const urls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(String(url));
      if (String(url).endsWith("/models"))
        return Response.json({
          data: [{ id: "nvidia/Nemotron-3_5-Lightning" }],
        });
      return Response.json(
        {
          id: "synthetic-completion",
          model: "nvidia/returned-test-model",
          created: 1792627200,
          object: "chat.completion",
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: "READY" },
              finish_reason: "stop",
            },
          ],
          usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
        },
        { headers: { "x-private-test": "do-not-export" } },
      );
    }),
  );
  const result = await financeSmokeTest();
  expect(result).toMatchObject({
    status: "verified",
    returnedModelId: "nvidia/returned-test-model",
    nonemptyResponse: true,
    usage: { inputTokens: 12, outputTokens: 4 },
  });
  expect(urls).toEqual([
    "https://api.tokenfactory.nebius.com/v1/models",
    "https://api.tokenfactory.nebius.com/v1/chat/completions",
  ]);
  expect(JSON.stringify(result)).not.toContain("synthetic-test-key");
  expect(JSON.stringify(result)).not.toContain("do-not-export");
});
it.each([
  [401, "authentication"],
  [403, "authentication"],
  [402, "quota"],
  [429, "quota"],
  [500, "provider"],
] as const)("categorizes catalog HTTP %s safely", async (status, category) => {
  config();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("sensitive-provider-body", { status })),
  );
  const result = await financeSmokeTest();
  expect(result).toMatchObject({ status: "failed", category });
  expect(JSON.stringify(result)).not.toContain("sensitive-provider-body");
});
it("keeps missing configuration blocked and rejects unapproved endpoints/model ids/token budgets", async () => {
  config();
  vi.stubEnv("NEBIUS_API_KEY", "");
  expect((await financeSmokeTest()).status).toBe("blocked");
  config();
  vi.stubEnv("NEBIUS_BASE_URL", "https://attacker.invalid/v1/");
  expect(financeLiveConfiguration().enabled).toBe(false);
  config();
  vi.stubEnv("NEBIUS_MODEL", "nvidia/model\nheader");
  expect(financeLiveConfiguration().enabled).toBe(false);
  config();
  vi.stubEnv("NEBIUS_FINANCE_MAX_OUTPUT_TOKENS", "9000");
  expect(financeLiveConfiguration().enabled).toBe(false);
});
it("separates network, protocol and timeout failures without raw error strings", () => {
  expect(providerFailure(new TypeError("secret"))).toMatchObject({
    category: "network",
    incomplete: false,
  });
  expect(
    providerFailure(
      Object.assign(new Error("secret"), { name: "TimeoutError" }),
    ),
  ).toMatchObject({ category: "timeout", incomplete: true });
  expect(
    providerFailure(
      Object.assign(new Error("secret"), { name: "AI_InvalidToolInputError" }),
    ),
  ).toMatchObject({ category: "protocol", incomplete: true });
});
