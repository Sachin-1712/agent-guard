import { createHash } from "node:crypto";

// Structure only. Values never reach the fingerprint — otherwise ordinary data
// churn would look like drift and every monitor would scream constantly.

export type FieldType =
  | "string"
  | "number"
  | "boolean"
  | "null"
  | "object"
  | "array"
  | "unknown";

/** Flat map of dot-notation path -> type, e.g. { "data.tags[]": "string" }. */
export type SchemaMap = Record<string, string>;

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

function typeOf(value: JsonValue): FieldType {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  switch (typeof value) {
    case "string":
      return "string";
    case "number":
      return "number";
    case "boolean":
      return "boolean";
    case "object":
      return "object";
    default:
      return "unknown";
  }
}

function join(parent: string, key: string): string {
  return parent ? `${parent}.${key}` : key;
}

function walk(value: JsonValue, path: string, out: SchemaMap): void {
  const type = typeOf(value);

  if (type === "object") {
    const entries = Object.entries(value as Record<string, JsonValue>);
    if (path) out[path] = "object";
    for (const [key, child] of entries.sort(([a], [b]) => a.localeCompare(b))) {
      walk(child, join(path, key), out);
    }
    return;
  }

  if (type === "array") {
    const items = value as JsonValue[];
    const elementPath = `${path}[]`;
    if (path) out[path] = "array";
    if (items.length === 0) {
      // No sample to learn from. Recorded as unknown so a later concrete type
      // is treated as ambiguity (warning), not a breaking type change.
      out[elementPath] = "unknown";
      return;
    }
    // Merge every element so an array of mixed shapes yields the union of
    // fields rather than whatever happened to be first.
    const merged: SchemaMap = {};
    for (const item of items) {
      const branch: SchemaMap = {};
      walk(item, elementPath, branch);
      for (const [key, childType] of Object.entries(branch)) {
        const existing = merged[key];
        merged[key] =
          existing && existing !== childType
            ? Array.from(new Set([...existing.split("|"), childType])).sort().join("|")
            : childType;
      }
    }
    Object.assign(out, merged);
    return;
  }

  out[path || "$"] = type;
}

/** Infers the structural schema of a parsed JSON document. */
export function inferSchema(value: JsonValue): SchemaMap {
  const out: SchemaMap = {};
  walk(value, "", out);
  return out;
}

/**
 * Stable sha256 over the sorted path->type pairs. Key order in the source
 * document cannot change the hash; a structural change always does.
 */
export function fingerprint(schema: SchemaMap): string {
  const canonical = Object.keys(schema)
    .sort()
    .map((path) => `${path}:${schema[path]}`)
    .join("\n");
  return createHash("sha256").update(canonical).digest("hex");
}

export function parseJson(body: string): { ok: true; value: JsonValue } | { ok: false; reason: string } {
  try {
    return { ok: true, value: JSON.parse(body) as JsonValue };
  } catch {
    return { ok: false, reason: "Response body is not valid JSON." };
  }
}
