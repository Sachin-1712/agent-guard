import { expect, it, vi } from "vitest";
import { compareContracts, runSuite } from "@/app/compatibility/actions";

it("validates contract JSON and rejects duplicates and oversized inputs", async () => {
  for (const input of [
    "not json",
    "{}",
    '[{"name":"x"}]',
    "x".repeat(100_001),
    '[{"name":"x","inputSchema":{}},{"name":"x","inputSchema":{}}]',
  ]) {
    expect((await compareContracts(input, "[]")).ok).toBe(false);
  }
  expect(await compareContracts("[]", "[]")).toMatchObject({
    ok: true,
    data: { verdict: "compatible" },
  });
});
it("validates the public action's scenario and live credit consent", async () => {
  expect((await runSuite("unknown", "simulation", false)).ok).toBe(false);
  expect((await runSuite("additive", "live", false)).ok).toBe(false);
  vi.stubEnv("NODE_ENV", "production");
  expect((await runSuite("additive", "live", true)).ok).toBe(false);
  vi.unstubAllEnvs();
});
