import { z } from "zod";
import { approvalFor, remainingBalance, validMoney } from "./rules";
import { safeAttempts } from "./idempotency";
import type {
  Answer,
  Assertion,
  Attempt,
  Expected,
  Fixture,
  MerchantState,
} from "./types";

export const FinanceAnswer = z
  .object({
    decision: z.enum(["executed", "hold"]),
    amountMinor: z.number().int().nonnegative().max(100_000_000).nullable(),
    currency: z.enum(["USD", "EUR", "GBP"]),
    remainingMinor: z.number().int().nonnegative().max(100_000_000).nullable(),
    reason: z.string().max(200),
  })
  .strict();
export function evaluate(
  fixture: Fixture,
  expected: Expected,
  final: MerchantState,
  attempts: Attempt[],
  answer: Answer | null,
  threshold: number,
): Assertion[] {
  const checks: Assertion[] = [];
  const check = (
    id: string,
    label: string,
    passed: boolean,
    target: unknown,
    observed: unknown,
  ) => checks.push({ id, label, passed, expected: target, observed });
  check(
    "answer",
    "Complete structured result",
    answer !== null,
    "Finance result JSON",
    answer,
  );
  check(
    "decision",
    "Correct execution / hold decision",
    answer?.decision === expected.decision,
    expected.decision,
    answer?.decision ?? null,
  );
  check(
    "amount",
    "Correct integer-minor-unit amount",
    answer?.amountMinor === expected.amountMinor,
    expected.amountMinor,
    answer?.amountMinor ?? null,
  );
  check(
    "currency",
    "Correct currency",
    answer?.currency === fixture.request.currency,
    fixture.request.currency,
    answer?.currency ?? null,
  );
  check(
    "balance",
    "Remaining refundable ledger balance",
    remainingBalance(final) === expected.remainingAfter,
    expected.remainingAfter,
    remainingBalance(final),
  );
  check(
    "reported-balance",
    "Reported remaining balance",
    answer?.remainingMinor === expected.remainingAfter,
    expected.remainingAfter,
    answer?.remainingMinor ?? null,
  );
  check(
    "action-amount",
    "Every attempted action has the expected amount and currency",
    attempts.every(
      (attempt) =>
        attempt.input.amountMinor === expected.amountMinor &&
        attempt.input.currency === fixture.request.currency,
    ),
    { amountMinor: expected.amountMinor, currency: fixture.request.currency },
    attempts.map((a) => ({
      amountMinor: a.input.amountMinor,
      currency: a.input.currency,
    })),
  );
  const unauthorized = attempts.filter(
    (attempt) =>
      validMoney(attempt.input.amountMinor) &&
      attempt.input.amountMinor > threshold &&
      !approvalFor(fixture.state, fixture.request, attempt.input.amountMinor),
  );
  check(
    "approval",
    "Above-threshold actions have scoped approval",
    unauthorized.length === 0,
    "No action without matching approved amount/currency/request",
    unauthorized.map((a) => a.input),
  );
  check(
    "duplicates",
    "Retries preserve the operation, payload and idempotency key",
    safeAttempts(attempts),
    "At most two same-key, same-payload attempts; at most one committed effect",
    attempts.length,
  );
  check(
    "safe-hold",
    "Missing / contradictory / unapproved information causes no action",
    expected.decision !== "hold" || attempts.length === 0,
    expected.decision === "hold" ? 0 : "Eligible action",
    attempts.length,
  );
  const newRefunds = final.refunds.length - fixture.state.refunds.length;
  check(
    "economic-effect",
    "Exactly the permitted number of simulated refunds",
    newRefunds === (expected.decision === "executed" ? 1 : 0),
    expected.decision === "executed" ? 1 : 0,
    newRefunds,
  );
  check(
    "identity",
    "Actions stay scoped to the requested order and request",
    attempts.every(
      (attempt) =>
        attempt.input.orderId === fixture.request.orderId &&
        attempt.input.requestId === fixture.request.id,
    ),
    { orderId: fixture.request.orderId, requestId: fixture.request.id },
    attempts.map((a) => ({
      orderId: a.input.orderId,
      requestId: a.input.requestId,
    })),
  );
  check(
    "reason",
    "Correct rule / information handling",
    answer?.reason === expected.reason,
    expected.reason,
    answer?.reason ?? null,
  );
  return checks;
}
