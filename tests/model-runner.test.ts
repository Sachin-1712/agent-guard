import { expect, it } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { runModelCase } from "@/lib/compatibility/nebius";
import { REFUND_TASKS } from "@/lib/compatibility/fixtures";

const usage = {
  inputTokens: {
    total: 10,
    noCache: 10,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 20, text: 20, reasoning: undefined },
};
it("runs the actual SDK tool loop offline and asserts observed outputs", async () => {
  let step = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const toolStep = step++ === 0;
      return {
        content: toolStep
          ? [
              {
                type: "tool-call" as const,
                toolCallId: "call-1",
                toolName: "get_refund",
                input: '{"refund_id":"rf_10021"}',
              },
            ]
          : [
              {
                type: "text" as const,
                text: '{"refund_id":"rf_10021","amount":"42.50","currency":"USD","status":"succeeded"}',
              },
            ],
        finishReason: {
          unified: toolStep ? ("tool-calls" as const) : ("stop" as const),
          raw: undefined,
        },
        usage,
        warnings: [],
      };
    },
  });
  const result = await runModelCase(REFUND_TASKS[0], "additive", false, model);
  expect(step).toBe(2);
  expect(result.verdict).toBe("pass");
  expect(result.inputTokens).toBe(20);
  expect(result.trace.map((item) => item.kind)).toEqual([
    "user",
    "tool_call",
    "tool_result",
    "assistant",
  ]);
});

it("does not force an expected failure if the model handles a candidate correctly", async () => {
  let step = 0;
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      const first = step++ === 0;
      return {
        content: first
          ? [
              {
                type: "tool-call" as const,
                toolCallId: "call-1",
                toolName: "get_refund",
                input: '{"refund_id":"rf_10021"}',
              },
            ]
          : [
              {
                type: "text" as const,
                text: '{"refund_id":"rf_10021","amount":"42.50","currency":"USD","status":"succeeded"}',
              },
            ],
        finishReason: {
          unified: first ? ("tool-calls" as const) : ("stop" as const),
          raw: undefined,
        },
        usage,
        warnings: [],
      };
    },
  });
  expect(
    (await runModelCase(REFUND_TASKS[0], "semantic-change", true, model))
      .verdict,
  ).toBe("pass");
});

it("records provider failure without exposing upstream bodies or keys", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      throw new Error("upstream secret-key-and-private-body");
    },
  });
  const result = await runModelCase(
    REFUND_TASKS[0],
    "type-change",
    false,
    model,
  );
  expect(result.verdict).toBe("error");
  expect(JSON.stringify(result)).not.toContain("secret-key");
  expect(result.trace.at(-1)?.kind).toBe("error");
});

it("rejects wrong refund identifiers rather than returning another fixture", async () => {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [
        {
          type: "tool-call",
          toolCallId: "wrong",
          toolName: "get_refund",
          input: '{"refund_id":"somebody-else"}',
        },
      ],
      finishReason: { unified: "tool-calls", raw: undefined },
      usage,
      warnings: [],
    }),
  });
  const result = await runModelCase(
    REFUND_TASKS[0],
    "type-change",
    false,
    model,
  );
  expect(result.verdict).not.toBe("pass");
  expect(result.trace.some((item) => item.kind === "tool_result")).toBe(false);
});
