import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalJson, fingerprintTool, toolListHash, type Json } from "../src/hash.ts";

const search = {
  name: "search",
  description: "Search the catalogue.",
  inputSchema: {
    type: "object",
    properties: { query: { type: "string" }, limit: { type: "integer" } },
    required: ["query", "limit"],
  },
};

test("key order does not change the hash", () => {
  const reordered = {
    name: "search",
    description: "Search the catalogue.",
    inputSchema: {
      required: ["query", "limit"],
      properties: { limit: { type: "integer" }, query: { type: "string" } },
      type: "object",
    },
  };
  assert.equal(fingerprintTool(search).tool_hash, fingerprintTool(reordered).tool_hash);
});

test("`required` and `type` arrays are treated as sets", () => {
  const a: Json = { type: ["string", "null"], required: ["a", "b"] };
  const b: Json = { type: ["null", "string"], required: ["b", "a"] };
  assert.equal(canonicalJson(a), canonicalJson(b));
});

test("enum order and other arrays are preserved", () => {
  assert.notEqual(canonicalJson({ enum: ["a", "b"] }), canonicalJson({ enum: ["b", "a"] }));
  assert.notEqual(canonicalJson({ items: [1, 2] }), canonicalJson({ items: [2, 1] }));
});

test("a property literally named `required` is not sorted as a set", () => {
  const a: Json = { properties: { required: { enum: ["x", "y"] } } };
  const b: Json = { properties: { required: { enum: ["y", "x"] } } };
  assert.notEqual(canonicalJson(a), canonicalJson(b));
});

test("description changes do not change tool_hash, only description_hash", () => {
  const edited = { ...search, description: "Search the whole catalogue." };
  const before = fingerprintTool(search);
  const after = fingerprintTool(edited);
  assert.equal(before.tool_hash, after.tool_hash);
  assert.equal(before.input_schema_hash, after.input_schema_hash);
  assert.notEqual(before.description_hash, after.description_hash);
});

test("a schema change changes tool_hash and input_schema_hash", () => {
  const changed = {
    ...search,
    inputSchema: { ...search.inputSchema, properties: { query: { type: "string" }, limit: { type: "string" } } },
  };
  assert.notEqual(fingerprintTool(search).tool_hash, fingerprintTool(changed).tool_hash);
  assert.notEqual(fingerprintTool(search).input_schema_hash, fingerprintTool(changed).input_schema_hash);
});

test("a rename changes tool_hash but not input_schema_hash", () => {
  const renamed = { ...search, name: "search_catalogue" };
  assert.notEqual(fingerprintTool(search).tool_hash, fingerprintTool(renamed).tool_hash);
  assert.equal(fingerprintTool(search).input_schema_hash, fingerprintTool(renamed).input_schema_hash);
});

test("hashes are sha256 hex and stable across runs", () => {
  const f = fingerprintTool(search);
  assert.match(f.tool_hash, /^[0-9a-f]{64}$/);
  assert.equal(f.tool_hash, fingerprintTool(structuredClone(search)).tool_hash);
  assert.equal(f.input_property_count, 2);
});

test("missing inputSchema and outputSchema are handled", () => {
  const f = fingerprintTool({ name: "ping" });
  assert.equal(f.input_property_count, 0);
  assert.equal(f.description_hash, null);
  assert.equal(f.output_schema_hash, null);
});

test("toolListHash ignores tool order", () => {
  const a = fingerprintTool(search);
  const b = fingerprintTool({ name: "ping" });
  assert.equal(toolListHash([a, b]), toolListHash([b, a]));
  assert.notEqual(toolListHash([a, b]), toolListHash([a]));
});
