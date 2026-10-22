import { describe, expect, it } from "vitest";
import {
  compareMcpTools,
  compareMcpSnapshots,
  snapshotMcpTools,
  type McpToolContract,
} from "@/lib/mcp-contract";
import { inferSchema, fingerprint } from "@/lib/schema";
import { diffSchemas } from "@/lib/diff";

const base = (): McpToolContract => ({
  name: "refund",
  description: "Read only",
  inputSchema: {
    type: "object",
    properties: {
      amount: { type: "number" },
      currency: { type: "string", enum: ["USD", "EUR"] },
    },
    required: ["amount"],
  },
  outputSchema: {
    type: "object",
    properties: { status: { type: "string" } },
    required: ["status"],
  },
});

describe("MCP literal contracts", () => {
  it("detects nested declared types and output property removals", () => {
    const a = base(),
      b = base();
    a.outputSchema!.properties = {
      refund: { type: "object", properties: { amount: { type: "number" } } },
    };
    b.outputSchema!.properties = {
      refund: { type: "object", properties: { amount: { type: "string" } } },
    };
    expect(compareMcpTools([a], [b]).verdict).toBe("breaking");
    b.outputSchema!.properties = {};
    expect(compareMcpTools([a], [b]).verdict).toBe("breaking");
  });
  it("treats wider output enums as breaking and narrower ones as compatible", () => {
    const a = base(),
      b = base();
    a.outputSchema!.properties = { status: { type: "string", enum: ["paid"] } };
    b.outputSchema!.properties = {
      status: { type: "string", enum: ["paid", "pending"] },
    };
    expect(compareMcpTools([a], [b]).verdict).toBe("breaking");
    expect(compareMcpTools([b], [a]).verdict).toBe("compatible");
  });
  it("reproduces the legacy false negative and fixes declared type comparison", () => {
    const a = base(),
      b = base();
    b.inputSchema.properties = {
      amount: { type: "string" },
      currency: { type: "string", enum: ["USD", "EUR"] },
    };
    expect(fingerprint(inferSchema(a.inputSchema))).toBe(
      fingerprint(inferSchema(b.inputSchema)),
    );
    const result = compareMcpTools([a], [b]);
    expect(result.verdict).toBe("breaking");
    expect(result.changes).toContainEqual(
      expect.objectContaining({
        path: "/tools/refund/inputSchema/properties/amount/type",
        from: '"number"',
        to: '"string"',
      }),
    );
  });
  it("ignores object, tool, enum and required ordering", () => {
    const a = base(),
      b = base();
    b.inputSchema.required = ["currency", "amount"];
    a.inputSchema.required = ["amount", "currency"];
    b.inputSchema.properties = {
      currency: { enum: ["EUR", "USD"], type: "string" },
      amount: { type: "number" },
    };
    const other = { ...base(), name: "other" };
    expect(snapshotMcpTools([a, other])).toEqual(snapshotMcpTools([other, b]));
  });
  it("detects a required input added without changing JavaScript shape", () => {
    const b = base();
    b.inputSchema.required = ["currency"];
    expect(compareMcpTools([base()], [b]).verdict).toBe("breaking");
  });
  it("treats input enum narrowing as breaking and widening as compatible", () => {
    const b = base();
    b.inputSchema.properties = {
      amount: { type: "number" },
      currency: { type: "string", enum: ["USD"] },
    };
    expect(compareMcpTools([base()], [b]).verdict).toBe("breaking");
    expect(compareMcpTools([b], [base()]).verdict).toBe("compatible");
  });
  it("distinguishes integer/number input widening from narrowing", () => {
    const integer = base();
    integer.inputSchema.properties = {
      amount: { type: "integer" },
      currency: { type: "string", enum: ["USD", "EUR"] },
    };
    expect(compareMcpTools([integer], [base()]).verdict).toBe("compatible");
    expect(compareMcpTools([base()], [integer]).verdict).toBe("breaking");
  });
  it("detects output required guarantees disappearing", () => {
    const b = base();
    b.outputSchema!.required = [];
    expect(compareMcpTools([base()], [b]).verdict).toBe("breaking");
  });
  it("detects removed tools and treats new tools as additive", () => {
    expect(compareMcpTools([base()], []).verdict).toBe("breaking");
    expect(compareMcpTools([], [base()]).verdict).not.toBe("breaking");
  });
  it("accepts an optional output property addition", () => {
    const b = base();
    b.outputSchema!.properties = {
      status: { type: "string" },
      receipt: { type: "string" },
    };
    expect(compareMcpTools([base()], [b]).verdict).toBe("compatible");
  });
  it("does not treat a new optional input enum as narrowing an existing field", () => {
    const b = base();
    const properties = b.inputSchema.properties as Record<
      string,
      import("@/lib/schema").JsonValue
    >;
    properties.mode = { type: "string", enum: ["fast"] };
    expect(compareMcpTools([base()], [b]).verdict).toBe("compatible");
  });
  it("distinguishes reserved-looking property names from contract keywords", () => {
    const a = base(),
      b = base();
    a.outputSchema!.properties = { inputSchema: { type: "integer" } };
    b.outputSchema!.properties = { inputSchema: { type: "number" } };
    expect(compareMcpTools([a], [b]).verdict).toBe("breaking");
    const c = base();
    c.inputSchema.properties = {
      type: { type: "string" },
      properties: { type: "string" },
    };
    c.inputSchema.required = [];
    expect(
      compareMcpTools(
        [
          {
            name: "refund",
            inputSchema: { type: "object", properties: {}, required: [] },
          },
        ],
        [{ name: "refund", inputSchema: c.inputSchema }],
      ).verdict,
    ).toBe("compatible");
  });
  it("reviews changed descriptions and annotations", () => {
    const b = base();
    b.description = "May write";
    b.annotations = { readOnlyHint: false };
    expect(compareMcpTools([base()], [b]).verdict).toBe("review");
  });
  it("cannot certify unsupported schema references, even if unchanged", () => {
    const a = base();
    a.inputSchema.$ref = "#/$defs/Refund";
    expect(compareMcpTools([a], [a])).toMatchObject({
      verdict: "review",
      changes: [],
    });
  });
  it("requires recapture of legacy MCP baselines", () => {
    expect(
      compareMcpSnapshots({ type: "string" }, snapshotMcpTools([base()])),
    ).toMatchObject({ verdict: "review" });
  });
  it("rejects duplicate names and excessive nesting", () => {
    expect(() => snapshotMcpTools([base(), base()])).toThrow(/unique/);
    const a = base();
    let nested: Record<string, import("@/lib/schema").JsonValue> = {};
    for (let i = 0; i < 35; i++) nested = { properties: nested };
    a.inputSchema = nested;
    expect(() => snapshotMcpTools([a])).toThrow(/nesting/);
  });
  it("escapes tool and field names without path collisions", () => {
    const a = base();
    a.name = "a/b~c";
    expect(Object.keys(snapshotMcpTools([a]))).toContain("/tools/a~1b~0c");
  });
});

describe("existing REST semantics", () => {
  it("continues ignoring ordinary data value churn", () => {
    expect(fingerprint(inferSchema({ amount: 4250, status: "paid" }))).toBe(
      fingerprint(inferSchema({ amount: 1, status: "pending" })),
    );
  });
  it("still detects concrete response type changes", () => {
    expect(
      diffSchemas(inferSchema({ amount: 10 }), inferSchema({ amount: "10" }))[0]
        .severity,
    ).toBe("breaking");
  });
  it("retains nullable/empty array ambiguity", () => {
    expect(
      diffSchemas(
        inferSchema({ a: null, b: [] }),
        inferSchema({ a: "x", b: [1] }),
      ),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ severity: "warning" }),
      ]),
    );
  });
});
