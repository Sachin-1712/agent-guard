import { canonicalJson, type Json, type ToolFingerprint } from "./hash.ts";

// Two levels of diff:
//   1. diffToolLists — between two tools/list snapshots of one server, using
//      fingerprints only (that is all the daily JSONL stores).
//   2. diffInputSchemas — between two stored input schemas of one tool, to
//      say WHAT changed and whether a caller relying on the old shape breaks.

export type ToolChange =
  | { kind: "added"; tool: string }
  | { kind: "removed"; tool: string }
  | { kind: "renamed"; from: string; to: string }
  | { kind: "input_schema_changed"; tool: string; before: string; after: string }
  | { kind: "output_schema_changed"; tool: string }
  | { kind: "description_changed"; tool: string };

/**
 * A rename is inferred when exactly one removed tool and exactly one added
 * tool share an identical, non-empty input schema. Argument-less tools are
 * never paired: "{}" matches too much to be evidence of anything.
 */
export function diffToolLists(before: ToolFingerprint[], after: ToolFingerprint[]): ToolChange[] {
  const prev = new Map(before.map((t) => [t.name, t]));
  const next = new Map(after.map((t) => [t.name, t]));
  const changes: ToolChange[] = [];

  const removed = before.filter((t) => !next.has(t.name));
  const added = after.filter((t) => !prev.has(t.name));

  const renamedFrom = new Set<string>();
  const renamedTo = new Set<string>();
  for (const old of removed) {
    if (old.input_property_count === 0) continue;
    const sameSchemaRemoved = removed.filter((t) => t.input_schema_hash === old.input_schema_hash);
    const candidates = added.filter((t) => t.input_schema_hash === old.input_schema_hash);
    if (sameSchemaRemoved.length === 1 && candidates.length === 1) {
      changes.push({ kind: "renamed", from: old.name, to: candidates[0].name });
      renamedFrom.add(old.name);
      renamedTo.add(candidates[0].name);
    }
  }

  for (const t of removed) if (!renamedFrom.has(t.name)) changes.push({ kind: "removed", tool: t.name });
  for (const t of added) if (!renamedTo.has(t.name)) changes.push({ kind: "added", tool: t.name });

  for (const [name, old] of prev) {
    const cur = next.get(name);
    if (!cur) continue;
    if (old.input_schema_hash !== cur.input_schema_hash) {
      changes.push({
        kind: "input_schema_changed",
        tool: name,
        before: old.input_schema_hash,
        after: cur.input_schema_hash,
      });
    }
    if (old.output_schema_hash !== cur.output_schema_hash) {
      changes.push({ kind: "output_schema_changed", tool: name });
    }
    if (old.description_hash !== cur.description_hash) {
      changes.push({ kind: "description_changed", tool: name });
    }
  }

  return changes.sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

function sortKey(c: ToolChange): string {
  return `${c.kind}:${"tool" in c ? c.tool : `${c.from}>${c.to}`}`;
}

// ---------------------------------------------------------------------------
// Input-schema diff

export type SchemaChangeKind =
  | "property_added_optional"
  | "property_added_required"
  | "property_removed"
  | "became_required"
  | "became_optional"
  | "type_changed"
  | "type_widened"
  | "enum_values_removed"
  | "enum_values_added"
  | "enum_introduced"
  | "enum_dropped"
  | "annotation_changed"
  | "other_changed";

export type SchemaChange = {
  /** Dot path to the property; "" is the schema root, "[]" an array's items. */
  path: string;
  kind: SchemaChangeKind;
  /**
   * Would a caller that keeps sending arguments shaped for the OLD schema now
   * be rejected or misread? That is the case for agents with pinned tool
   * definitions, cached plans or hard-coded workflows. An agent that re-reads
   * tools/list every session may adapt instead — see the report's caveats.
   */
  breaking: boolean;
  before?: Json;
  after?: Json;
};

const BREAKING: Record<SchemaChangeKind, boolean> = {
  property_added_optional: false,
  property_added_required: true,
  property_removed: true,
  became_required: true,
  became_optional: false,
  type_changed: true,
  type_widened: false,
  enum_values_removed: true,
  enum_values_added: false,
  enum_introduced: true, // any value was allowed before, now only a few are
  enum_dropped: false, // the restriction is gone, so every old value still fits
  annotation_changed: false,
  other_changed: false,
};

type Obj = { [key: string]: Json };

function asObj(v: Json | undefined): Obj | null {
  return v !== null && v !== undefined && typeof v === "object" && !Array.isArray(v) ? v : null;
}

function typeOf(schema: Obj): string | null {
  const t = schema.type;
  if (typeof t === "string") return t;
  if (Array.isArray(t)) return canonicalJson(t);
  return null;
}

function stringSet(v: Json | undefined): Set<string> {
  return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
}

function join(path: string, key: string): string {
  return path === "" ? key : `${path}.${key}`;
}

function push(out: SchemaChange[], path: string, kind: SchemaChangeKind, before?: Json, after?: Json) {
  const change: SchemaChange = { path, kind, breaking: BREAKING[kind] };
  if (before !== undefined) change.before = before;
  if (after !== undefined) change.after = after;
  out.push(change);
}

// Keywords this diff understands structurally. Anything else that differs
// (limits, patterns, combinators, remote $refs…) is reported once per path as
// other_changed so nothing is silently dropped. other_changed is NOT proof of
// compatibility: a new minLength lands there too, so the report lists those
// separately for a human to read.
const HANDLED = new Set(["type", "properties", "required", "enum", "items"]);

/** Text for the reader. Cannot make a previously valid call invalid. */
const ANNOTATIONS = new Set(["title", "description", "examples", "$comment"]);

const MAX_REF_HOPS = 10;

/** Follows local refs ("#/…"). Sibling keywords, such as a description, win. */
function resolveRef(schema: Json, root: Json): Json {
  let current = schema;
  for (let hop = 0; hop < MAX_REF_HOPS; hop++) {
    const obj = asObj(current);
    if (!obj || typeof obj.$ref !== "string" || !obj.$ref.startsWith("#/")) return current;
    let target: Json | undefined = root;
    for (const part of obj.$ref.slice(2).split("/")) {
      target = asObj(target)?.[decodeURIComponent(part).replaceAll("~1", "/").replaceAll("~0", "~")];
    }
    const found = asObj(target);
    if (!found) return current;
    const { $ref: _ref, ...siblings } = obj;
    void _ref;
    current = { ...found, ...siblings };
  }
  return current;
}

function typeSet(schema: Obj): Set<string> {
  return typeof schema.type === "string" ? new Set([schema.type]) : stringSet(schema.type);
}

/** True when every value the old type allowed is still allowed. */
function typeWidened(a: Obj, b: Obj): boolean {
  if (b.type === undefined) return true;
  if (a.type === undefined) return false;
  const next = typeSet(b);
  return [...typeSet(a)].every((t) => next.has(t) || (t === "integer" && next.has("number")));
}

export function diffInputSchemas(
  before: Json,
  after: Json,
  path = "",
  rootBefore: Json = before,
  rootAfter: Json = after,
): SchemaChange[] {
  const out: SchemaChange[] = [];
  // An inline type swapped for an equivalent $ref is not a change for callers.
  // Identical refs stay unresolved, which also stops recursive schemas looping.
  const sameRef = asObj(before)?.$ref !== undefined && asObj(before)?.$ref === asObj(after)?.$ref;
  const a = asObj(sameRef ? before : resolveRef(before, rootBefore));
  const b = asObj(sameRef ? after : resolveRef(after, rootAfter));

  if (!a || !b) {
    if (canonicalJson(before) !== canonicalJson(after)) push(out, path, "other_changed", before, after);
    return out;
  }

  const ta = typeOf(a);
  const tb = typeOf(b);
  if (ta !== tb) {
    // A type change makes deeper comparisons meaningless; report it alone.
    push(out, path, typeWidened(a, b) ? "type_widened" : "type_changed", a.type ?? null, b.type ?? null);
    return out;
  }

  const ea = stringSet(a.enum);
  const eb = stringSet(b.enum);
  if (a.enum !== undefined && b.enum === undefined) {
    push(out, path, "enum_dropped", a.enum, undefined);
  } else if (a.enum === undefined && b.enum !== undefined) {
    push(out, path, "enum_introduced", undefined, b.enum);
  } else if (a.enum !== undefined && b.enum !== undefined) {
    const lost = [...ea].filter((x) => !eb.has(x));
    const gained = [...eb].filter((x) => !ea.has(x));
    if (lost.length) push(out, path, "enum_values_removed", lost, undefined);
    if (gained.length) push(out, path, "enum_values_added", undefined, gained);
  }

  const pa = asObj(a.properties) ?? {};
  const pb = asObj(b.properties) ?? {};
  const ra = stringSet(a.required);
  const rb = stringSet(b.required);

  for (const key of Object.keys(pa).sort()) {
    const p = join(path, key);
    if (!(key in pb)) {
      push(out, p, "property_removed", pa[key], undefined);
      continue;
    }
    if (!ra.has(key) && rb.has(key)) push(out, p, "became_required");
    if (ra.has(key) && !rb.has(key)) push(out, p, "became_optional");
    out.push(...diffInputSchemas(pa[key], pb[key], p, rootBefore, rootAfter));
  }
  for (const key of Object.keys(pb).sort()) {
    if (key in pa) continue;
    push(out, join(path, key), rb.has(key) ? "property_added_required" : "property_added_optional", undefined, pb[key]);
  }

  if (a.items !== undefined || b.items !== undefined) {
    out.push(...diffInputSchemas(a.items ?? null, b.items ?? null, `${path}[]`, rootBefore, rootAfter));
  }

  const otherKeys = new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => !HANDLED.has(k)));
  const differs = (keys: string[]) => {
    const pick = (o: Obj) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
    return canonicalJson(pick(a)) !== canonicalJson(pick(b));
  };
  if (differs([...otherKeys].filter((k) => ANNOTATIONS.has(k)))) push(out, path, "annotation_changed");
  if (differs([...otherKeys].filter((k) => !ANNOTATIONS.has(k)))) push(out, path, "other_changed");

  return out;
}
