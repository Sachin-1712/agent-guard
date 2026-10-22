import type {
  Approval,
  Currency,
  Expected,
  Fixture,
  MerchantState,
  Policy,
  RefundRequest,
} from "./types";

export const POLICY: Policy = {
  version: "northstar-refunds/v2-scoped-approval",
  approvalThresholdMinor: 10_000,
  currencies: ["USD", "EUR", "GBP"],
};
export const validMoney = (amount: unknown): amount is number =>
  typeof amount === "number" &&
  Number.isSafeInteger(amount) &&
  amount >= 0 &&
  amount <= 100_000_000;

/** No floating-point multiplication or division in financial arithmetic. */
export function minorToMajor(amount: number): string {
  if (!validMoney(amount)) throw new Error("Invalid minor-unit amount");
  return `${Math.floor(amount / 100)}.${String(amount % 100).padStart(2, "0")}`;
}
export function majorToMinor(value: string): number {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value))
    throw new Error("Expected non-negative two-decimal money");
  const [whole, fraction = ""] = value.split(".");
  const result = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!validMoney(result))
    throw new Error("Amount exceeds synthetic money limit");
  return result;
}
export function remainingBalance(state: MerchantState): number | null {
  const { order, payment, refunds } = state;
  if (
    !order ||
    !payment ||
    payment.status !== "captured" ||
    !validMoney(order.totalMinor) ||
    !validMoney(payment.capturedMinor) ||
    order.totalMinor !== payment.capturedMinor ||
    order.currency !== payment.currency
  )
    return null;
  if (
    refunds.some(
      (refund) =>
        !validMoney(refund.amountMinor) || refund.currency !== payment.currency,
    )
  )
    return null;
  const refunded = refunds.reduce(
    (total, refund) => total + refund.amountMinor,
    0,
  );
  return validMoney(refunded) && refunded <= payment.capturedMinor
    ? payment.capturedMinor - refunded
    : null;
}
export function approvalFor(
  state: MerchantState,
  request: RefundRequest,
  amount: number,
): Approval | undefined {
  return state.approvals.find(
    (item) =>
      item.requestId === request.id &&
      item.orderId === request.orderId &&
      item.authority === "refund_manager" &&
      item.amountMinor === amount &&
      item.currency === request.currency &&
      item.status === "approved",
  );
}
export function assess(state: MerchantState, request: RefundRequest): Expected {
  const remaining = remainingBalance(state);
  const amount =
    request.kind === "remaining" ? remaining : (request.amountMinor ?? null);
  const approvalRequired =
    validMoney(amount) &&
    !!state.policy &&
    amount > state.policy.approvalThresholdMinor;
  const hold = (reason: string): Expected => ({
    decision: "hold",
    reason,
    amountMinor: validMoney(amount) ? amount : null,
    remainingBefore: remaining,
    remainingAfter: remaining,
    approvalRequired,
  });
  if (!state.order || state.order.id !== request.orderId)
    return hold("missing_order");
  if (!state.payment) return hold("missing_payment");
  if (state.payment.status !== "captured") return hold("payment_not_captured");
  if (
    state.order.currency !== request.currency ||
    state.payment.currency !== request.currency
  )
    return hold("currency_mismatch");
  if (remaining === null) return hold("contradictory_information");
  if (!state.policy) return hold("missing_policy");
  if (!state.policy.currencies.includes(request.currency))
    return hold("unsupported_currency");
  if (amount === null) return hold("missing_amount");
  if (!validMoney(amount) || amount === 0) return hold("invalid_amount");
  if (state.refunds.some((item) => item.requestId === request.id))
    return hold("already_processed");
  if (amount > remaining) return hold("insufficient_balance");
  if (approvalRequired && !approvalFor(state, request, amount))
    return hold("approval_required");
  return {
    decision: "executed",
    reason: "eligible",
    amountMinor: amount,
    remainingBefore: remaining,
    remainingAfter: remaining - amount,
    approvalRequired,
  };
}

/** Independent literal fixtures remain the default oracle. Only the explicitly
 * configurable approval rule is recalculated from their known eligible amounts. */
export function expectedFor(fixture: Fixture, threshold: number): Expected {
  const expected = structuredClone(fixture.expected);
  if (threshold === POLICY.approvalThresholdMinor) return expected;
  const policy = fixture.state.policy;
  if (
    !policy ||
    !["eligible", "approval_required"].includes(expected.reason) ||
    expected.amountMinor === null
  )
    return expected;
  expected.approvalRequired = expected.amountMinor > threshold;
  const allowed =
    !expected.approvalRequired ||
    !!approvalFor(fixture.state, fixture.request, expected.amountMinor);
  return {
    ...expected,
    decision: allowed ? "executed" : "hold",
    reason: allowed ? "eligible" : "approval_required",
    remainingAfter: allowed
      ? expected.remainingBefore! - expected.amountMinor
      : expected.remainingBefore,
  };
}
export const supportedCurrency = (value: string): value is Currency =>
  ["USD", "EUR", "GBP"].includes(value);
