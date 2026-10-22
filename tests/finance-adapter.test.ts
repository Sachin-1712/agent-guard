import { expect, it } from "vitest";
import { adaptAgent } from "@/lib/finance/agent-under-test";
import { runFinanceCase, runFinance } from "@/lib/finance/harness";
import { FINANCE_FIXTURES } from "@/lib/finance/fixtures";
import { externalComparison } from "../demo/finance-external-agent";
import { rlsConfiguration } from "../scripts/finance-rls-check";

it("runs a second agent through the original evaluator without claiming live inference", async () => {
  const report = await externalComparison();
  expect(report.mode).toBe("offline");
  expect(report.models.runtimeVerified).toBe(false);
  expect(report.models.baseline).toBeNull();
  expect(report.versions.agents?.candidate).toContain("new-key-bug");
  expect(report.cases.map((c) => c.verdict)).toEqual(["pass", "fail"]);
  expect(
    report.cases[1].assertions.find((a) => a.id === "duplicates")?.passed,
  ).toBe(false);
});
it("closes tool access after an agent returns, and enforces a finite call budget", async () => {
  let late: (() => unknown) | undefined;
  const agent = adaptAgent({
    version: "test/v1",
    async run({ tools }) {
      late = tools.getRequest;
      for (let n = 0; n < 33; n++) tools.getPayment();
      return null;
    },
  });
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    agent,
  );
  expect(result.verdict).toBe("application_error");
  expect(() => late!()).toThrow("closed");
});
it("marks a stalled adapter incomplete and disables late financial writes", async () => {
  let late: (() => unknown) | undefined;
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    adaptAgent(
      {
        version: "stall/v1",
        async run({ tools }) {
          late = () =>
            tools.simulateRefund({
              requestId: "req_sample",
              orderId: "ord_sample",
              amountMinor: 5000,
              currency: "USD",
              idempotencyKey: "req_sample",
            });
          return new Promise(() => {});
        },
      },
      10,
    ),
  );
  expect(result.verdict).toBe("incomplete");
  expect(() => late!()).toThrow("closed");
  expect(result.finalState.refunds).toHaveLength(0);
});
it("rejects unknown action arguments and unsupported structured answers", async () => {
  const agent = adaptAgent({
    version: "bad/v1",
    async run({ tools }) {
      tools.simulateRefund({ currency: "USD", arbitrary: "unsupported" });
      return null;
    },
  });
  expect(
    (
      await runFinanceCase(
        FINANCE_FIXTURES[0],
        "control",
        false,
        10000,
        1,
        agent,
      )
    ).verdict,
  ).toBe("application_error");
});
it("can repeat a local adapter without fake model metadata", async () => {
  const report = await runFinance("control", {
    guided: true,
    executionMode: "offline",
    agentVersions: { baseline: "hold/v1", candidate: "hold/v1" },
    repeats: 3,
    agent: adaptAgent({
      version: "hold/v1",
      async run() {
        return null;
      },
    }),
  });
  expect(report.cases).toHaveLength(6);
  expect(report.cases.every((c) => c.verdict === "incomplete")).toBe(true);
  expect(report.models.runtimeVerified).toBe(false);
});
it("does not let an agent swallow a tool-contract violation and return a passing answer", async () => {
  const report = await externalComparison();
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    adaptAgent({
      version: "swallow/v1",
      async run({ tools }) {
        try {
          tools.simulateRefund({ unsupported: true });
        } catch {
          /* Deliberate faulty handler. */
        }
        return report.cases[0].answer;
      },
    }),
  );
  expect(result.verdict).toBe("application_error");
});
it("the executable RLS checker refuses absent approval, secret keys and mismatched projects", () => {
  expect(() => rlsConfiguration({}, false)).toThrow("BLOCKED");
  const env = {
    FINANCE_RLS_TEST_APPROVED: "true",
    NEXT_PUBLIC_SUPABASE_URL: "https://synthetic.supabase.co",
    FINANCE_RLS_APPROVED_URL: "https://synthetic.supabase.co/",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_invalid",
    FINANCE_RLS_A_EMAIL: "a@example.invalid",
    FINANCE_RLS_A_PASSWORD: "synthetic",
    FINANCE_RLS_B_EMAIL: "b@example.invalid",
    FINANCE_RLS_B_PASSWORD: "synthetic",
  };
  expect(() => rlsConfiguration(env, true)).toThrow("public/anon");
  expect(() =>
    rlsConfiguration(
      {
        ...env,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_synthetic",
        FINANCE_RLS_APPROVED_URL: "https://other.supabase.co/",
      },
      true,
    ),
  ).toThrow("exactly match");
});
