import { expect, it } from "vitest";
import { FINANCE_FIXTURES } from "@/lib/finance/fixtures";
import { RefundEnvironment } from "@/lib/finance/environment";
import { evaluate } from "@/lib/finance/evaluator";
import { runFinance, runFinanceCase } from "@/lib/finance/harness";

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
