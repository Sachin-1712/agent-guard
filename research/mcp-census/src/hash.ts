import { createHash } from "node:crypto";

// Stable hashing of MCP tool definitions.
//
// Two tool lists that are semantically identical must hash identically, no
// matter how the server happened to serialise them. So before hashing:
//   - object keys are sorted, recursively;
//   - arrays keep their order, EXCEPT the JSON Schema keywords whose arrays
//     are sets: `required` and `type` (["string","null"] == ["null","string"]).
//     Only arrays of strings under those keys are sorted, so a property that
//     happens to be named "required" is left alone.
// `enum` is deliberately NOT sorted: some clients present enum order to the
// model, so a reorder is treated as a (minor) change.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const SET_KEYWORDS = new Set(["required", "type"]);

export function canonicalize(value: Json, parentKey?: string): Json {
  if (Array.isArray(value)) {
    const items = value.map((item) => canonicalize(item));
    const isStringSet =
      parentKey !== undefined &&
      SET_KEYWORDS.has(parentKey) &&
      items.every((item) => typeof item === "string");
    return isStringSet ? [...(items as string[])].sort() : items;
  }
  if (value !== null && typeof value === "object") {
    const out: { [key: string]: Json } = {};
    for (const key of Object.keys(value).sort()) {
      const child = value[key];
      if (child === undefined) continue;
      out[key] = canonicalize(child, key);
    }
    return out;
  }
  return value;
}

export function canonicalJson(value: Json): string {
  return JSON.stringify(canonicalize(value));
}

export function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export type ToolDefinition = {
  name: string;
  description?: string;
  inputSchema?: Json;
  outputSchema?: Json;
};

export type ToolFingerprint = {
  name: string;
  /** sha256 of canonical {name, inputSchema}: the identity an agent calls. */
  tool_hash: string;
  /** sha256 of the canonical inputSchema alone: lets us spot renames. */
  input_schema_hash: string;
  /** Tracked separately: descriptions steer the model but aren't the contract. */
  description_hash: string | null;
  output_schema_hash: string | null;
  /** Number of top-level input properties (0 for an empty/argument-less tool). */
  input_property_count: number;
};

export function fingerprintTool(tool: ToolDefinition): ToolFingerprint {
  const inputSchema = tool.inputSchema ?? null;
  return {
    name: tool.name,
    tool_hash: sha256(canonicalJson({ name: tool.name, inputSchema })),
    input_schema_hash: sha256(canonicalJson(inputSchema)),
    description_hash:
      typeof tool.description === "string" ? sha256(tool.description) : null,
    output_schema_hash:
      tool.outputSchema === undefined ? null : sha256(canonicalJson(tool.outputSchema)),
    input_property_count: countProperties(inputSchema),
  };
}

function countProperties(schema: Json): number {
  if (schema === null || typeof schema !== "object" || Array.isArray(schema)) return 0;
  const props = schema.properties;
  if (props === null || typeof props !== "object" || Array.isArray(props)) return 0;
  return Object.keys(props).length;
}

/** Order-independent hash of a whole tool list (sorted by tool name). */
export function toolListHash(fingerprints: ToolFingerprint[]): string {
  const parts = fingerprints.map((f) => `${f.name}\u0000${f.tool_hash}`).sort();
  return sha256(parts.join("\n"));
}
