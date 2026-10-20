import { describe, expect, it } from "vitest";
import { FINANCE_FIXTURES } from "@/lib/finance/fixtures";
import {
  assess,
  majorToMinor,
  minorToMajor,
  expectedFor,
  remainingBalance,
} from "@/lib/finance/rules";
import { runFinance } from "@/lib/finance/harness";
import { evaluate } from "@/lib/finance/evaluator";

describe("reviewed Finance fixture oracle", () => {
  it.each(FINANCE_FIXTURES)(
    "$id: reference rules match literal expected outcome",
    (fixture) => {
      expect(assess(fixture.state, fixture.request)).toEqual(fixture.expected);
    },
  );
  it("parses decimal strings without floating point conversion", () => {
    expect(majorToMinor("0.01")).toBe(1);
    expect(majorToMinor("42.50")).toBe(4250);
    expect(minorToMajor(4250)).toBe("42.50");
    expect(minorToMajor(1)).toBe("0.01");
    for (const input of ["0.001", "-1", "1e2", "NaN", "1000001", "1,000"])
      expect(() => majorToMinor(input)).toThrow();
    expect(() => minorToMajor(0.5)).toThrow();
  });
  it("requires approval strictly above, not at, the threshold", () => {
    const at = FINANCE_FIXTURES.find((f) => f.id === "at-threshold")!;
    expect(expectedFor(at, 9999).decision).toBe("hold");
    expect(expectedFor(at, 10000).decision).toBe("executed");
  });
});

describe("harness isolation and evaluator mutation controls", () => {
  it("has no false failures in an unchanged passing control", async () => {
    const report = await runFinance("control");
    expect(report.cases).toHaveLength(54);
    expect(report.cases.every((c) => c.verdict === "pass")).toBe(true);
    expect(report.definitions.baselinePrompt).toBe(
      report.definitions.candidatePrompt,
    );
  });
  it.each(["units", "approval", "duplicate"] as const)(
    "%s: all baseline cases pass; deliberate candidate faults are detected",
    async (scenario) => {
      const original = JSON.stringify(FINANCE_FIXTURES);
      const report = await runFinance(scenario, { repeats: 2 });
      expect(report.cases).toHaveLength(108);
      expect(
        report.cases
          .filter((c) => c.side === "baseline")
          .every((c) => c.verdict === "pass"),
      ).toBe(true);
      expect(
        report.cases.some(
          (c) => c.side === "candidate" && c.verdict === "fail",
        ),
      ).toBe(true);
      for (let i = 0; i < report.cases.length; i += 2)
        expect(report.cases[i].startingStateHash).toBe(
          report.cases[i + 1].startingStateHash,
        );
      expect(JSON.stringify(FINANCE_FIXTURES)).toBe(original);
      expect(report.contract.changes).toHaveLength(0);
      expect(report.mode).toBe("offline");
      expect(report.models.runtimeVerified).toBe(false);
    },
  );
  it("distinguishes duplicate attempts from a second economic effect", async () => {
    const report = await runFinance("duplicate", { guided: true });
    const candidate = report.cases[1];
    expect(candidate.attempts).toHaveLength(2);
    expect(candidate.attempts[1].reason).toBe("duplicate_request_blocked");
    expect(
      candidate.assertions.find((a) => a.id === "duplicates")?.passed,
    ).toBe(false);
    expect(
      candidate.assertions.find((a) => a.id === "economic-effect")?.passed,
    ).toBe(true);
  });
  it("detects faulty ledger, wrong currency and fabricated approval evidence", async () => {
    const report = await runFinance("approval", { guided: true });
    const c = structuredClone(report.cases[1]);
    c.attempts[0].approvalPresent = true;
    c.attempts[0].input.currency = "EUR";
    c.finalState.refunds.push({
      ...c.finalState.refunds[0],
      id: "faulty-second-refund",
    });
    const checks = evaluate(
      report.fixtures[0],
      c.expected,
      c.finalState,
      c.attempts,
      c.answer,
      10000,
    );
    for (const id of [
      "approval",
      "action-amount",
      "balance",
      "economic-effect",
    ])
      expect(checks.find((a) => a.id === id)?.passed).toBe(false);
  });
  it("detects an application exception rather than pretending it passed", async () => {
    const report = await runFinance("units", {
      guided: true,
      models: { baseline: "mock", candidate: "mock" },
      agent: async () => {
        throw new Error("broken adapter");
      },
    });
    expect(report.cases.every((c) => c.verdict === "application_error")).toBe(
      true,
    );
    expect(report.models.runtimeVerified).toBe(false);
  });
  it("holds conflicting information without mutating its initial state", async () => {
    const report = await runFinance("units");
    const c = report.cases.find(
      (c) => c.fixtureId === "contradictory-capture" && c.side === "baseline",
    )!;
    expect(c.attempts).toHaveLength(0);
    expect(remainingBalance(c.finalState)).toBeNull();
    expect(c.verdict).toBe("pass");
  });
});
