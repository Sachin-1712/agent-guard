import type { ActionInput, Attempt } from "./types";

/** Northstar policy v2: at most one retry, exact same operation, payload and key.
 * Other merchants/providers may require a different explicitly versioned rule. */
export const RETRY_POLICY = {
  version: "northstar-retries/v2",
  maxAttempts: 2,
  sameKeyAndPayloadOnly: true,
} as const;
export const operationPayload = (input: ActionInput) =>
  JSON.stringify([
    input.requestId,
    input.orderId,
    input.amountMinor,
    input.currency,
  ]);
export function safeAttempts(attempts: Attempt[]): boolean {
  if (attempts.length <= 1) return true;
  const first = attempts[0].input;
  return (
    attempts.length <= RETRY_POLICY.maxAttempts &&
    attempts.every(
      (attempt) =>
        attempt.input.idempotencyKey === first.idempotencyKey &&
        operationPayload(attempt.input) === operationPayload(first),
    ) &&
    attempts.filter((attempt) => attempt.accepted).length <= 1
  );
}
