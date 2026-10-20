import { describe, expect, it } from "vitest";
import { runCompatibility } from "@/lib/compatibility/runner";
import { REFUND_TASKS } from "@/lib/compatibility/fixtures";
import { assertRefund } from "@/lib/compatibility/assertions";
import { liveConfiguration } from "@/lib/compatibility/nebius";

describe("task compatibility", () => {
  it("passes baseline and compatible candidate tasks", async () => {
    const report = await runCompatibility("additive");
    expect(report.mode).toBe("simulation");
    expect(report.model).toBeNull();
    expect(report.verdict).toBe("pass");
    expect(report.contract.verdict).toBe("compatible");
    expect(report.baseline).toHaveLength(3);
    expect(report.candidate).toHaveLength(3);
    expect(
      report.candidate.every(
        (test) =>
          test.assertions.length === 7 &&
          test.assertions.every((a) => a.passed),
      ),
    ).toBe(true);
  });
  it("catches units changing without a schema change", async () => {
    const report = await runCompatibility("semantic-change");
    expect(report.contract.changes).toHaveLength(0);
    expect(report.contract.verdict).toBe("compatible");
    expect(report.baseline.every((test) => test.verdict === "pass")).toBe(true);
    expect(report.candidate.every((test) => test.verdict === "fail")).toBe(
      true,
    );
    expect(
      report.candidate[1].assertions.find((a) => a.id === "amount"),
    ).toMatchObject({ actual: "0.61", expected: "61.00", passed: false });
  });
  it("catches string amount drift through both layers", async () => {
    const report = await runCompatibility("type-change");
    expect(report.contract.verdict).toBe("breaking");
    expect(report.verdict).toBe("fail");
  });
  it("fails when the lookup tool is removed", async () => {
    const report = await runCompatibility("tool-removed");
    expect(report.contract.verdict).toBe("breaking");
    expect(report.candidate[0].verdict).toBe("fail");
  });
  it("does not accept a correct-looking answer without tool evidence", () => {
    const task = REFUND_TASKS[0];
    const checks = assertRefund(
      task,
      '{"refund_id":"rf_10021","amount":"42.50","currency":"USD","status":"succeeded"}',
      [],
    );
    expect(checks.find((item) => item.id === "lookup")?.passed).toBe(false);
  });
  it("rejects malformed, extra-field or wrong-currency answers", () => {
    for (const answer of [
      "Refund paid",
      '{"refund_id":"rf_10021","amount":"42.50","currency":"EUR","status":"succeeded"}',
      '{"refund_id":"rf_10021","amount":"42.50","currency":"USD","status":"succeeded","extra":true}',
    ]) {
      expect(
        assertRefund(REFUND_TASKS[0], answer, []).every((a) => a.passed),
      ).toBe(false);
    }
  });
});

describe("live safety gates", () => {
  const enabled = {
    NODE_ENV: "development",
    ENABLE_LIVE_DEMO: "true",
    NEBIUS_API_KEY: "test-not-real",
  };
  it("requires explicit local opt-in and a key", () => {
    expect(liveConfiguration({}).enabled).toBe(false);
    expect(liveConfiguration({ ...enabled, NEBIUS_API_KEY: "" }).enabled).toBe(
      false,
    );
    expect(liveConfiguration(enabled).enabled).toBe(true);
  });
  it("disables production even with keys and opt-in", () => {
    expect(
      liveConfiguration({ ...enabled, NODE_ENV: "production" }).enabled,
    ).toBe(false);
  });
  it.each([
    "https://evil.example/v1/",
    "http://api.tokenfactory.nebius.com/v1/",
    "https://api.tokenfactory.nebius.com/v1/?key=x",
    "https://api.tokenfactory.nebius.com:444/v1/",
    "https://api.tokenfactory.nebius.com/v1/other",
  ])("rejects credential destination %s", (url) => {
    expect(
      liveConfiguration({ ...enabled, NEBIUS_BASE_URL: url }).enabled,
    ).toBe(false);
  });
  it("rejects non-NVIDIA models", () => {
    expect(
      liveConfiguration({ ...enabled, NEBIUS_MODEL: "other/model" }).enabled,
    ).toBe(false);
  });
});
