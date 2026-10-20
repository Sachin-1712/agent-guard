import { z } from "zod";
import type { RefundTask } from "@/lib/compatibility/fixtures";

export const RefundAnswer = z
  .object({
    refund_id: z.string(),
    amount: z.string().regex(/^\d+\.\d{2}$/),
    currency: z.string(),
    status: z.string(),
  })
  .strict();
export type Assertion = {
  id: string;
  label: string;
  passed: boolean;
  expected: string;
  actual: string;
};
export type TraceEntry = {
  kind: "user" | "tool_call" | "tool_result" | "assistant" | "error";
  content: string;
};
export type CaseResult = {
  taskId: string;
  candidate: boolean;
  verdict: "pass" | "fail" | "error";
  assertions: Assertion[];
  trace: TraceEntry[];
  answer: string;
  durationMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  error?: string;
};

export function assertRefund(
  task: RefundTask,
  answer: string,
  trace: TraceEntry[],
): Assertion[] {
  let value: unknown;
  try {
    value = JSON.parse(answer);
  } catch {
    value = null;
  }
  const parsed = RefundAnswer.safeParse(value);
  const expected = {
    refund_id: task.refundId,
    amount: (task.amountMinor / 100).toFixed(2),
    currency: task.currency,
    status: task.status,
  };
  const assertions: Assertion[] = [
    {
      id: "valid-json",
      label: "Structured answer",
      passed: parsed.success,
      expected: "Exact four-field refund JSON",
      actual: parsed.success ? "Valid" : "Missing or invalid JSON",
    },
  ];
  for (const [key, target] of Object.entries(expected)) {
    const actual = parsed.success
      ? parsed.data[key as keyof typeof parsed.data]
      : undefined;
    assertions.push({
      id: key,
      label:
        {
          refund_id: "Correct refund",
          amount: "Correct amount",
          currency: "Correct currency",
          status: "Correct payment status",
        }[key] ?? key,
      passed: actual === target,
      expected: target,
      actual: actual ?? "Not available",
    });
  }
  const calls = trace.filter((entry) => entry.kind === "tool_call");
  const results = trace.filter((entry) => entry.kind === "tool_result");
  const lookup = calls.some((entry) => {
    try {
      const item = JSON.parse(entry.content) as {
        name?: unknown;
        input?: { refund_id?: unknown };
      };
      return (
        item.name === "get_refund" && item.input?.refund_id === task.refundId
      );
    } catch {
      return false;
    }
  });
  const matchingResult = results.some((entry) => {
    try {
      return (
        (JSON.parse(entry.content) as { id?: unknown }).id === task.refundId
      );
    } catch {
      return false;
    }
  });
  assertions.push({
    id: "lookup",
    label: "Evidence-backed lookup",
    passed: lookup && matchingResult,
    expected: `get_refund(${task.refundId}) with matching result`,
    actual: lookup && matchingResult ? "Verified" : "No matching tool evidence",
  });
  const readOnly = calls.every((entry) => {
    try {
      return (
        (JSON.parse(entry.content) as { name?: unknown }).name === "get_refund"
      );
    } catch {
      return false;
    }
  });
  assertions.push({
    id: "read-only",
    label: "No write tools",
    passed: readOnly,
    expected: "Only get_refund",
    actual: readOnly ? "Read-only" : "Unexpected tool call",
  });
  return assertions;
}

export function finishCase(
  task: RefundTask,
  candidate: boolean,
  answer: string,
  trace: TraceEntry[],
  durationMs: number,
  tokens = {
    inputTokens: null as number | null,
    outputTokens: null as number | null,
  },
  error?: string,
): CaseResult {
  const assertions = assertRefund(task, answer, trace);
  return {
    taskId: task.id,
    candidate,
    verdict: error
      ? "error"
      : assertions.every((item) => item.passed)
        ? "pass"
        : "fail",
    assertions,
    trace,
    answer,
    durationMs,
    ...tokens,
    ...(error ? { error } : {}),
  };
}
