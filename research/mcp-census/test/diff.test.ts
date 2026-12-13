import assert from "node:assert/strict";
import { test } from "node:test";
import { diffInputSchemas, diffToolLists } from "../src/diff.ts";
import { fingerprintTool, type Json, type ToolDefinition } from "../src/hash.ts";

const obj = (properties: Record<string, Json>, required: string[] = []): Json => ({
  type: "object",
  properties,
  required,
});

const tool = (name: string, inputSchema: Json, description?: string): ToolDefinition => ({
  name,
  inputSchema,
  description,
});

const fp = (tools: ToolDefinition[]) => tools.map(fingerprintTool);

// ---------------------------------------------------------------- tool lists

test("identical lists produce no changes", () => {
  const list = [tool("a", obj({ x: { type: "string" } }))];
  assert.deepEqual(diffToolLists(fp(list), fp(structuredClone(list))), []);
});

test("added and removed tools", () => {
  const before = [tool("a", obj({ x: { type: "string" } }))];
  const after = [tool("b", obj({ y: { type: "number" } }))];
  assert.deepEqual(diffToolLists(fp(before), fp(after)), [
    { kind: "added", tool: "b" },
    { kind: "removed", tool: "a" },
  ]);
});

test("rename is inferred when one removed and one added tool share a schema", () => {
  const schema = obj({ query: { type: "string" } }, ["query"]);
  const changes = diffToolLists(fp([tool("search", schema)]), fp([tool("search_docs", schema)]));
  assert.deepEqual(changes, [{ kind: "renamed", from: "search", to: "search_docs" }]);
});

test("argument-less tools are never paired as renames", () => {
  const empty = obj({});
  const changes = diffToolLists(fp([tool("ping", empty)]), fp([tool("health", empty)]));
  assert.deepEqual(changes, [
    { kind: "added", tool: "health" },
    { kind: "removed", tool: "ping" },
  ]);
});

test("ambiguous renames (two candidates) fall back to added/removed", () => {
  const s = obj({ id: { type: "string" } });
  const changes = diffToolLists(fp([tool("get", s)]), fp([tool("fetch", s), tool("read", s)]));
  assert.deepEqual(
    changes.map((c) => c.kind),
    ["added", "added", "removed"],
  );
});

test("input schema change on a surviving tool", () => {
  const before = [tool("a", obj({ x: { type: "string" } }))];
  const after = [tool("a", obj({ x: { type: "integer" } }))];
  const [change] = diffToolLists(fp(before), fp(after));
  assert.equal(change.kind, "input_schema_changed");
});

test("description-only change is reported separately", () => {
  const s = obj({ x: { type: "string" } });
  const changes = diffToolLists(fp([tool("a", s, "old")]), fp([tool("a", s, "new")]));
  assert.deepEqual(changes, [{ kind: "description_changed", tool: "a" }]);
});

test("tool order on the wire is irrelevant", () => {
  const a = tool("a", obj({ x: { type: "string" } }));
  const b = tool("b", obj({ y: { type: "string" } }));
  assert.deepEqual(diffToolLists(fp([a, b]), fp([b, a])), []);
});

// -------------------------------------------------------------- input schema

const kinds = (before: Json, after: Json) =>
  diffInputSchemas(before, after).map((c) => `${c.path}:${c.kind}:${c.breaking}`);

test("optional property added is non-breaking", () => {
  assert.deepEqual(kinds(obj({ a: { type: "string" } }), obj({ a: { type: "string" }, b: { type: "number" } })), [
    "b:property_added_optional:false",
  ]);
});

test("required property added is breaking", () => {
  assert.deepEqual(
    kinds(obj({ a: { type: "string" } }), obj({ a: { type: "string" }, b: { type: "number" } }, ["b"])),
    ["b:property_added_required:true"],
  );
});

test("property removed is breaking", () => {
  assert.deepEqual(kinds(obj({ a: { type: "string" }, b: { type: "string" } }), obj({ a: { type: "string" } })), [
    "b:property_removed:true",
  ]);
});

test("optional -> required is breaking, required -> optional is not", () => {
  const p = { a: { type: "string" } };
  assert.deepEqual(kinds(obj(p), obj(p, ["a"])), ["a:became_required:true"]);
  assert.deepEqual(kinds(obj(p, ["a"]), obj(p)), ["a:became_optional:false"]);
});

test("type change is breaking and reported once, without descending", () => {
  const before = obj({ q: { type: "object", properties: { x: { type: "string" } } } });
  const after = obj({ q: { type: "string" } });
  assert.deepEqual(kinds(before, after), ["q:type_changed:true"]);
});

test("nested and array-item changes carry a path", () => {
  const before = obj({
    filter: { type: "object", properties: { from: { type: "string" } } },
    ids: { type: "array", items: { type: "string" } },
  });
  const after = obj({
    filter: { type: "object", properties: { from: { type: "integer" } } },
    ids: { type: "array", items: { type: "integer" } },
  });
  assert.deepEqual(kinds(before, after), ["filter.from:type_changed:true", "ids[]:type_changed:true"]);
});

test("enum values removed is breaking, added is not", () => {
  const e = (values: string[]) => obj({ sort: { type: "string", enum: values } });
  assert.deepEqual(kinds(e(["asc", "desc"]), e(["asc"])), ["sort:enum_values_removed:true"]);
  assert.deepEqual(kinds(e(["asc"]), e(["asc", "desc"])), ["sort:enum_values_added:false"]);
});

test("unhandled keyword changes surface as other_changed instead of vanishing", () => {
  const before = obj({ q: { type: "string", description: "old" } });
  const after = obj({ q: { type: "string", description: "new" } });
  assert.deepEqual(kinds(before, after), ["q:other_changed:false"]);
});

test("identical schemas produce no changes, regardless of key order", () => {
  const a: Json = { type: "object", properties: { a: { type: "string" } }, required: ["a"] };
  const b: Json = { required: ["a"], properties: { a: { type: "string" } }, type: "object" };
  assert.deepEqual(diffInputSchemas(a, b), []);
});
