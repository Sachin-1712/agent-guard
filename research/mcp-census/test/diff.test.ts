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

test("dropping an enum loosens the schema, introducing one tightens it", () => {
  const open = obj({ voice: { type: "string" } });
  const closed = obj({ voice: { type: "string", enum: ["low", "high"] } });
  assert.deepEqual(kinds(closed, open), ["voice:enum_dropped:false"]);
  assert.deepEqual(kinds(open, closed), ["voice:enum_introduced:true"]);
});

test("widening a type is non-breaking, narrowing it is breaking", () => {
  const t = (type: Json) => obj({ n: { type } });
  assert.deepEqual(kinds(t("string"), t(["string", "null"])), ["n:type_widened:false"]);
  assert.deepEqual(kinds(t("integer"), t("number")), ["n:type_widened:false"]);
  assert.deepEqual(kinds(t(["string", "null"]), t("string")), ["n:type_changed:true"]);
  assert.deepEqual(kinds(t("number"), t("integer")), ["n:type_changed:true"]);
});

test("an inline type replaced by an equivalent local $ref is not a change", () => {
  const first = { type: "string", maxLength: 80 };
  const before = obj({ first, last: { type: "string", maxLength: 80 } });
  const after = obj({ first, last: { $ref: "#/properties/first" } });
  assert.deepEqual(kinds(before, after), []);
});

test("a $ref to a different type is still caught", () => {
  const before = obj({ n: { type: "integer" }, id: { type: "string" } });
  const after = obj({ n: { type: "integer" }, id: { $ref: "#/properties/n" } });
  assert.deepEqual(kinds(before, after), ["id:type_changed:true"]);
});

test("recursive schemas terminate", () => {
  const node = (description: string): Json => ({
    type: "object",
    description,
    properties: { child: { $ref: "#" }, next: { $ref: "#/properties/next" } },
  });
  assert.deepEqual(kinds(node("old"), node("new")), [":annotation_changed:false"]);
});

test("wording changes are annotations; other keywords surface as other_changed", () => {
  const before = obj({ q: { type: "string", description: "old" } });
  assert.deepEqual(kinds(before, obj({ q: { type: "string", description: "new" } })), ["q:annotation_changed:false"]);
  assert.deepEqual(kinds(before, obj({ q: { type: "string", description: "old", minLength: 3 } })), [
    "q:other_changed:false",
  ]);
});

test("identical schemas produce no changes, regardless of key order", () => {
  const a: Json = { type: "object", properties: { a: { type: "string" } }, required: ["a"] };
  const b: Json = { required: ["a"], properties: { a: { type: "string" } }, type: "object" };
  assert.deepEqual(diffInputSchemas(a, b), []);
});
