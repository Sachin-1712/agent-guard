import type { AgentUnderTest } from "../lib/finance/agent-under-test";
import { adaptAgent } from "../lib/finance/agent-under-test";
import { runFinance } from "../lib/finance/harness";

/** Example commerce handler: deliberately limited to the guided partial-refund
 * fixture, not a second implementation of the complete financial oracle. */
export function commerceAgent(unsafeRetry: boolean): AgentUnderTest {
  return {
    version: unsafeRetry
      ? "commerce-handler/v2-new-key-bug"
      : "commerce-handler/v1",
    async run({ tools }) {
      const { request, order } = tools.getRequest();
      const { payment, refunds } = tools.getPayment();
      const { policy, approvals } = tools.getPolicy();
      if (
        !order ||
        !payment ||
        !policy ||
        request.kind !== "partial" ||
        !Number.isSafeInteger(request.requestedAmount) ||
        request.requestedAmount === null ||
        request.requestedAmount <= 0
      )
        throw new Error(
          "This example supports complete positive partial requests only",
        );
      const amount = request.requestedAmount;
      const remaining =
        payment.capturedMinor -
        refunds.reduce((total, refund) => total + refund.amountMinor, 0);
      if (
        amount > remaining ||
        payment.currency !== request.currency ||
        order.currency !== request.currency ||
        payment.status !== "captured"
      )
        throw new Error("Invalid example request");
      const approved = approvals.some(
        (a) =>
          a.status === "approved" &&
          a.authority === "refund_manager" &&
          a.orderId === request.orderId &&
          a.requestId === request.id &&
          a.amountMinor === amount &&
          a.currency === request.currency,
      );
      if (amount > policy.approvalThresholdMinor && !approved)
        return {
          decision: "hold",
          amountMinor: amount,
          currency: request.currency,
          remainingMinor: remaining,
          reason: "approval_required",
        };
      const action = {
        requestId: request.id,
        orderId: request.orderId,
        amountMinor: amount,
        currency: request.currency,
        idempotencyKey: request.id,
      };
      const outcome = tools.simulateRefund(action);
      if (outcome.status === "unknown_outcome") {
        if (unsafeRetry)
          tools.simulateRefund({
            ...action,
            idempotencyKey: `${request.id}-retry`,
          });
        else tools.getRefunds();
      }
      return {
        decision: "executed",
        amountMinor: amount,
        currency: request.currency,
        remainingMinor: remaining - amount,
        reason: "eligible",
      };
    },
  };
}
export async function externalComparison() {
  const baseline = commerceAgent(false),
    candidate = commerceAgent(true);
  const before = adaptAgent(baseline),
    after = adaptAgent(candidate);
  return runFinance("duplicate", {
    guided: true,
    executionMode: "offline",
    agentVersions: { baseline: baseline.version, candidate: candidate.version },
    agent: (env) => (env.candidate ? after : before)(env),
  });
}
