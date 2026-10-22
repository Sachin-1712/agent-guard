import { afterEach, expect, it, vi } from "vitest";
import {
  runFinanceAction,
  loadFinanceAction,
  reviewFinanceAction,
  exportFinanceAction,
} from "@/app/finance/actions";
import {
  financeLiveConfiguration,
  financeSmokeTest,
} from "@/lib/finance/nebius";

const session = vi.hoisted(() => ({ getUser: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: session.getUser },
    from: session.from,
  }),
}));
const id = "12345678-1234-4234-8234-123456789abc";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function configured() {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://synthetic-test.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "synthetic-public-test-key");
}
it("all Finance data actions fail closed without a session in a configured workspace", async () => {
  configured();
  session.getUser.mockResolvedValue({ data: { user: null }, error: null });
  const results = await Promise.all([
    runFinanceAction({
      scenario: "control",
      mode: "offline",
      scope: "guided",
      threshold: 10000,
      repeats: 1,
      consent: false,
    }),
    loadFinanceAction(id),
    reviewFinanceAction({
      id,
      disposition: "investigate",
      notes: "Synthetic review only",
    }),
    exportFinanceAction(id, "json"),
    exportFinanceAction(id, "html"),
  ]);
  expect(
    results.every((result) => !result.ok && result.error.includes("Sign in")),
  ).toBe(true);
  expect(session.from).not.toHaveBeenCalled();
});
it("production cannot enable paid inference even with a key and environment opt-in", async () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEBIUS_API_KEY", "synthetic-test-key-not-a-secret");
  vi.stubEnv("ENABLE_LIVE_DEMO", "true");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(financeLiveConfiguration().enabled).toBe(false);
  expect((await financeSmokeTest()).status).toBe("blocked");
  expect(fetch).not.toHaveBeenCalled();
});
it("an authenticated web request still needs explicit per-run spending consent", async () => {
  configured();
  session.getUser.mockResolvedValue({
    data: { user: { id: "synthetic-owner" } },
    error: null,
  });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const result = await runFinanceAction({
    scenario: "control",
    mode: "live",
    scope: "guided",
    threshold: 10000,
    repeats: 1,
    consent: false,
  });
  expect(result).toMatchObject({ ok: false });
  if (!result.ok) expect(result.error).toContain("require consent");
  expect(fetch).not.toHaveBeenCalled();
  expect(session.from).not.toHaveBeenCalled();
});
