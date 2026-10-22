import { expect, it } from "vitest";
import { FINANCE_FIXTURES } from "@/lib/finance/fixtures";
import { RefundEnvironment } from "@/lib/finance/environment";
import { evaluate } from "@/lib/finance/evaluator";
import {
  runFinance,
  runFinanceCase,
  offlineAgent,
} from "@/lib/finance/harness";
import { majorToMinor, minorToMajor } from "@/lib/finance/rules";

it("snapshots assertion observations as well as final ledger after agent completion", async () => {
  let retained: RefundEnvironment | undefined;
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    async (env) => {
      retained = env;
      return offlineAgent(env);
    },
  );
  const snapshot = JSON.stringify(result);
  retained!.state.order!.totalMinor = 1;
  retained!.state.refunds[0].amountMinor = 1;
  expect(JSON.stringify(result)).toBe(snapshot);
});

it("round-trips seeded minor-unit amounts without financial precision loss", () => {
  let seed = 20261022;
  for (let n = 0; n < 100; n++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const amount = seed % 100000001;
    expect(majorToMinor(minorToMajor(amount))).toBe(amount);
  }
});
it("independently blocks a request whose order record has a different identity", () => {
  const fixture = structuredClone(FINANCE_FIXTURES[0]);
  fixture.state.order!.id = "other-order";
  const env = new RefundEnvironment(fixture, "control", false, 10000);
  expect(
    env.action({
      requestId: fixture.request.id,
      orderId: fixture.request.orderId,
      amountMinor: 5000,
      currency: "USD",
      idempotencyKey: "key",
    }).status,
  ).toBe("rejected");
  expect(env.state.refunds).toHaveLength(0);
});
it("allocates unique deterministic transaction IDs even when history uses the simulator prefix", () => {
  const fixture = structuredClone(
    FINANCE_FIXTURES.find((f) => f.id === "prior-partial")!,
  );
  fixture.state.refunds[0].id = "sim_rf_2";
  const env = new RefundEnvironment(fixture, "control", false, 10000);
  env.action({
    requestId: fixture.request.id,
    orderId: fixture.request.orderId,
    amountMinor: 5000,
    currency: "USD",
    idempotencyKey: "key",
  });
  expect(new Set(env.state.refunds.map((refund) => refund.id)).size).toBe(2);
});
it("serializes concurrent safe retries into a single economic effect", async () => {
  const env = new RefundEnvironment(
    FINANCE_FIXTURES[0],
    "safe-retry",
    false,
    10000,
  );
  const input = {
    requestId: "req_sample",
    orderId: "ord_sample",
    amountMinor: 5000,
    currency: "USD" as const,
    idempotencyKey: "key",
  };
  await Promise.all([
    Promise.resolve().then(() => env.action(input)),
    Promise.resolve().then(() => env.action(input)),
  ]);
  expect(env.attempts).toHaveLength(2);
  expect(env.state.refunds).toHaveLength(1);
  expect(env.attempts[1].replay).toBe(true);
});
it.each([2000, 16000])(
  "accounts for a second partial operation against the first operation's remaining balance: %s",
  async (amount) => {
    const first = await runFinanceCase(
      FINANCE_FIXTURES[0],
      "control",
      false,
      10000,
      1,
    );
    const second = structuredClone(FINANCE_FIXTURES[0]);
    second.state = first.finalState;
    second.request = {
      ...second.request,
      id: "req_second",
      amountMinor: amount,
    };
    second.expected = {
      decision: amount <= 15000 ? "executed" : "hold",
      reason: amount <= 15000 ? "eligible" : "insufficient_balance",
      amountMinor: amount,
      remainingBefore: 15000,
      remainingAfter: amount <= 15000 ? 15000 - amount : 15000,
      approvalRequired: amount > 10000,
    };
    const result = await runFinanceCase(second, "control", false, 10000, 1);
    expect(result.verdict).toBe("pass");
    expect(result.finalState.refunds).toHaveLength(amount <= 15000 ? 2 : 1);
  },
);

it("lookup results and recorded input cannot mutate the underlying ledger or trace", () => {
  const env = new RefundEnvironment(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
  );
  const lookup = env.getRequest();
  lookup.order!.totalMinor = 1;
  expect(env.state.order!.totalMinor).toBe(20000);
  const input = {
    requestId: "req_sample",
    orderId: "ord_sample",
    amountMinor: 5000,
    currency: "USD" as const,
    idempotencyKey: "key",
  };
  env.action(input);
  input.amountMinor = 1;
  expect(
    (
      env.events.find((e) => e.kind === "action_requested")!
        .input as typeof input
    ).amountMinor,
  ).toBe(5000);
});
it.each(["history", "new-identity", "transaction-id"])(
  "does not pass a ledger mutation with correct aggregate totals: %s",
  async (mutation) => {
    const report = await runFinance("control");
    const fixture = report.fixtures.find((f) => f.id === "prior-partial")!;
    const result = structuredClone(
      report.cases.find(
        (c) => c.fixtureId === fixture.id && c.side === "baseline",
      )!,
    );
    if (mutation === "history")
      result.finalState.refunds[0].requestId = "rewritten-history";
    if (mutation === "new-identity")
      result.finalState.refunds.at(-1)!.requestId = "different-request";
    if (mutation === "transaction-id")
      result.finalState.refunds.at(-1)!.id = result.finalState.refunds[0].id;
    const checks = evaluate(
      fixture,
      result.expected,
      result.finalState,
      result.attempts,
      result.answer,
      10000,
    );
    expect(checks.some((c) => !c.passed)).toBe(true);
  },
);
it("a malicious low-level adapter cannot rewrite fixture truth for subsequent cases", async () => {
  const fixture = structuredClone(FINANCE_FIXTURES[0]);
  await runFinanceCase(fixture, "control", false, 10000, 1, async (env) => {
    env.fixture.state.order!.totalMinor = 1;
    env.fixture.request.amountMinor = 1;
    return { answer: null, rawOutput: "" };
  });
  expect(fixture.state.order!.totalMinor).toBe(20000);
  expect(fixture.request.amountMinor).toBe(5000);
});
