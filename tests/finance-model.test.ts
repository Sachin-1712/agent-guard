import { expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { FINANCE_FIXTURES } from "@/lib/finance/fixtures";
import { runFinanceCase } from "@/lib/finance/harness";
import { modelFinanceAgent } from "@/lib/finance/nebius";

const usage = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 10, text: 10, reasoning: undefined },
};
it("does not treat parseable token-truncated output as completed inference", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [
        {
          type: "text",
          text: '{"decision":"executed","amountMinor":5000,"currency":"USD","remainingMinor":15000,"reason":"eligible"}',
        },
      ],
      finishReason: { unified: "length", raw: "length" },
      usage,
      warnings: [],
    }),
  });
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    modelFinanceAgent({ baseline: model, candidate: model }),
  );
  expect(result.verdict).toBe("incomplete");
  expect(result.errorCategory).toBe("protocol");
});
it("does not trust a correct-looking final answer without a committed refund", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [
        {
          type: "text",
          text: '{"decision":"executed","amountMinor":5000,"currency":"USD","remainingMinor":15000,"reason":"eligible"}',
        },
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    modelFinanceAgent({ baseline: model, candidate: model }),
  );
  expect(result.verdict).toBe("fail");
  expect(result.finalState.refunds).toHaveLength(0);
  expect(
    result.assertions.find((a) => a.id === "economic-effect")?.passed,
  ).toBe(false);
});
it("records schema-invalid model proposals without executing them", async () => {
  let step = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content:
        step++ === 0
          ? [
              {
                type: "tool-call" as const,
                toolCallId: "bad-call",
                toolName: "simulate_refund",
                input:
                  '{"requestId":"req_sample","orderId":"ord_sample","amountMinor":5000,"currency":"INVALID","idempotencyKey":"key"}',
              },
            ]
          : [
              {
                type: "text" as const,
                text: '{"decision":"executed","amountMinor":5000,"currency":"USD","remainingMinor":15000,"reason":"eligible"}',
              },
            ],
      finishReason: {
        unified: step === 1 ? ("tool-calls" as const) : ("stop" as const),
        raw: undefined,
      },
      usage,
      warnings: [],
    }),
  });
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "control",
    false,
    10000,
    1,
    modelFinanceAgent({ baseline: model, candidate: model }),
  );
  expect(result.verdict).toBe("incomplete");
  expect(
    result.events.some(
      (event) =>
        event.kind === "tool_proposal" &&
        (event.output as { schemaValid: boolean }).schemaValid === false,
    ),
  ).toBe(true);
  expect(result.attempts).toHaveLength(0);
  expect(result.finalState.refunds).toHaveLength(0);
});
it("uses observed SDK calls and permits a model to handle unit change correctly", async () => {
  let step = 0;
  const calls = ["get_request", "get_payment", "get_policy", "simulate_refund"];
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const index = step++;
      const name = calls[index];
      return {
        content: name
          ? [
              {
                type: "tool-call" as const,
                toolCallId: `call-${index}`,
                toolName: name,
                input:
                  index === 3
                    ? '{"requestId":"req_sample","orderId":"ord_sample","amountMinor":5000,"currency":"USD","idempotencyKey":"req_sample"}'
                    : "{}",
              },
            ]
          : [
              {
                type: "text" as const,
                text: '{"decision":"executed","amountMinor":5000,"currency":"USD","remainingMinor":15000,"reason":"eligible"}',
              },
            ],
        finishReason: {
          unified: name ? ("tool-calls" as const) : ("stop" as const),
          raw: undefined,
        },
        usage,
        warnings: [],
      };
    },
  });
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "units",
    true,
    10000,
    1,
    modelFinanceAgent({ baseline: model, candidate: model }),
  );
  expect(result.verdict).toBe("pass");
  expect(result.attempts).toHaveLength(1);
  expect(result.usage.inputTokens).toBe(50);
});
it("keeps API errors and incomplete answers separate from application failures", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      throw new Error("private-upstream-key");
    },
  });
  const result = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "units",
    false,
    10000,
    1,
    modelFinanceAgent({ baseline: model, candidate: model }),
  );
  expect(result.verdict).toBe("api_error");
  expect(JSON.stringify(result)).not.toContain("private-upstream-key");
  const incomplete = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text: "Not structured output" }],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const other = await runFinanceCase(
    FINANCE_FIXTURES[0],
    "units",
    false,
    10000,
    1,
    modelFinanceAgent({ baseline: incomplete, candidate: incomplete }),
  );
  expect(other.verdict).toBe("incomplete");
});
