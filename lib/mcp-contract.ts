import type { SchemaMap, JsonValue } from "@/lib/schema";
import type { SchemaChange } from "@/lib/diff";
import { createHash } from "node:crypto";

export const MCP_FORMAT = "mcp-contract/v1";
const FORMAT_KEY = "$agentguard_format";
const SET_KEYS = new Set(["required", "enum", "type"]);
const COMPLEX_KEYS = new Set([
  "$ref",
  "$dynamicRef",
  "allOf",
  "anyOf",
  "oneOf",
  "not",
  "if",
  "then",
  "else",
  "dependentSchemas",
  "patternProperties",
  "unevaluatedProperties",
]);
export type McpToolContract = {
  name: string;
  description?: string;
  inputSchema: Record<string, JsonValue>;
  outputSchema?: Record<string, JsonValue>;
  annotations?: Record<string, JsonValue>;
};
export type ContractComparison = {
  verdict: "compatible" | "review" | "breaking";
  changes: SchemaChange[];
  limitations: string[];
};

const escape = (part: string) => part.replace(/~/g, "~0").replace(/\//g, "~1");

/** Canonicalizes JSON literals, not their JavaScript types. No REST inference. */
function canonical(value: JsonValue, key = "", depth = 0): JsonValue {
  if (depth > 32) throw new Error("Contract nesting exceeds 32 levels.");
  if (Array.isArray(value)) {
    const items = value.map((item) => canonical(item, "", depth + 1));
    return SET_KEYS.has(key)
      ? [
          ...new Map(
            items.map((item) => [JSON.stringify(item), item]),
          ).entries(),
        ]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([, item]) => item)
      : items;
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([childKey, child]) => [
          childKey,
          canonical(child, childKey, depth + 1),
        ]),
    );
  }
  if (typeof value === "number" && !Number.isFinite(value))
    throw new Error("Contract contains a non-finite number.");
  return value;
}

function flatten(value: JsonValue, path: string, out: SchemaMap): void {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    out[path] = "{}";
    for (const [key, child] of Object.entries(value))
      flatten(child, `${path}/${escape(key)}`, out);
  } else {
    out[path] = JSON.stringify(value);
  }
}

export function snapshotMcpTools(tools: McpToolContract[]): SchemaMap {
  if (tools.length > 200)
    throw new Error("At most 200 tools are supported per snapshot.");
  const out: SchemaMap = { [FORMAT_KEY]: MCP_FORMAT };
  const names = new Set<string>();
  for (const tool of tools
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name))) {
    if (!tool.name || tool.name.length > 128 || names.has(tool.name))
      throw new Error(
        "Tool names must be unique, non-empty and at most 128 characters.",
      );
    names.add(tool.name);
    const contract: Record<string, JsonValue> = {
      inputSchema: tool.inputSchema,
    };
    if (tool.outputSchema !== undefined)
      contract.outputSchema = tool.outputSchema;
    if (tool.description !== undefined) contract.description = tool.description;
    if (tool.annotations !== undefined) contract.annotations = tool.annotations;
    flatten(canonical(contract), `/tools/${escape(tool.name)}`, out);
  }
  if (Object.keys(out).length > 10_000)
    throw new Error("Contract exceeds 10,000 fields.");
  return out;
}

export function isMcpSnapshot(schema: SchemaMap): boolean {
  return schema[FORMAT_KEY] === MCP_FORMAT;
}

export function fingerprintMcpSnapshot(schema: SchemaMap): string {
  return createHash("sha256")
    .update(
      JSON.stringify(
        Object.entries(schema).sort(([a], [b]) => a.localeCompare(b)),
      ),
    )
    .digest("hex");
}

function types(encoded: string | undefined): Set<string> | null {
  if (encoded === undefined)
    return new Set([
      "string",
      "number",
      "integer",
      "boolean",
      "null",
      "object",
      "array",
    ]);
  try {
    const value: unknown = JSON.parse(encoded);
    const list = typeof value === "string" ? [value] : value;
    return Array.isArray(list) &&
      list.every(
        (item) =>
          typeof item === "string" &&
          [
            "string",
            "number",
            "integer",
            "boolean",
            "null",
            "object",
            "array",
          ].includes(item),
      )
      ? new Set(list)
      : null;
  } catch {
    return null;
  }
}
function accepts(superset: Set<string>, subset: Set<string>) {
  return [...subset].every(
    (type) =>
      superset.has(type) || (type === "integer" && superset.has("number")),
  );
}

function asSet(encoded: string | undefined): Set<string> | null {
  if (encoded === undefined) return new Set();
  try {
    const value: unknown = JSON.parse(encoded);
    return Array.isArray(value)
      ? new Set(value.map((item) => JSON.stringify(item)))
      : null;
  } catch {
    return null;
  }
}

function classify(
  path: string,
  from: string | undefined,
  to: string | undefined,
  baseline: SchemaMap,
): Pick<SchemaChange, "severity" | "note"> {
  const added = from === undefined;
  const removed = to === undefined;
  const input = /^\/tools\/[^/]+\/inputSchema(?:\/|$)/.test(path);
  const output = /^\/tools\/[^/]+\/outputSchema(?:\/|$)/.test(path);
  if (/^\/tools\/[^/]+$/.test(path))
    return {
      severity: added ? "info" : "breaking",
      note: added ? "tool added" : "tool removed",
    };
  // Property names can themselves be "type", "required", "properties", etc.
  // Skip over property-name segments instead of interpreting them as keywords.
  const segments = path.split("/");
  if (added && (input || output)) {
    for (let index = 4; index + 1 < segments.length; index++) {
      if (segments[index] !== "properties") continue;
      const propertyPath = segments.slice(0, index + 2).join("/");
      if (baseline[propertyPath] === undefined)
        return {
          severity: "info",
          note: "New property definition; required-field guarantees are compared separately.",
        };
      index++;
    }
  }
  if (/\/properties\/[^/]+$/.test(path))
    return {
      severity: removed && output ? "breaking" : added ? "info" : "warning",
      note: "Schema property definition changed; review required-field guarantees separately.",
    };
  if (
    path.endsWith("/description") ||
    /^\/tools\/[^/]+\/annotations(?:\/|$)/.test(path)
  )
    return {
      severity: "warning",
      note: "Behavioral guidance changed; review task traces. Annotations are not enforcement.",
    };
  if (path.endsWith("/required")) {
    const before = asSet(from),
      after = asSet(to);
    const incompatible =
      !before ||
      !after ||
      (input
        ? [...after].some((item) => !before.has(item))
        : [...before].some((item) => !after.has(item)));
    return {
      severity: incompatible ? "breaking" : "info",
      note: input
        ? "input required-field contract changed"
        : "output required-field guarantees changed",
    };
  }
  if (path.endsWith("/enum")) {
    const before = asSet(from),
      after = asSet(to);
    const incompatible = input
      ? added ||
        (!removed &&
          (!before || !after || [...before].some((item) => !after.has(item))))
      : removed ||
        (!added &&
          (!before || !after || [...after].some((item) => !before.has(item))));
    return {
      severity: incompatible ? "breaking" : "info",
      note: "accepted inputs or possible outputs changed",
    };
  }
  if (path.endsWith("/type")) {
    const newProperty =
      added &&
      path.includes("/properties/") &&
      baseline[path.slice(0, path.lastIndexOf("/"))] === undefined;
    if (newProperty)
      return {
        severity: "info",
        note: "Type declared for a newly added property; required-field rules compared separately.",
      };
    const before = types(from),
      after = types(to);
    if (!before || !after)
      return {
        severity: "warning",
        note: "Unrecognized JSON Schema type; manual review required.",
      };
    const compatible = input ? accepts(after, before) : accepts(before, after);
    return {
      severity: compatible ? "info" : "breaking",
      note: input
        ? "Accepted input types changed."
        : "Possible output types changed.",
    };
  }
  if (path.endsWith("/const"))
    return {
      severity: "breaking",
      note: "Constant constraint changed; review the accepted inputs or guaranteed output.",
    };
  if (path.endsWith("/additionalProperties"))
    return {
      severity: "warning",
      note: "Additional-property policy changed; review consumer assumptions.",
    };
  if (
    /\/(minimum|maximum|exclusiveMinimum|exclusiveMaximum|minLength|maxLength|minItems|maxItems|pattern|format|multipleOf)$/.test(
      path,
    )
  )
    return {
      severity: "warning",
      note: "Validation constraint changed; task-specific review required.",
    };
  if (path.endsWith("/outputSchema") && removed)
    return { severity: "breaking", note: "Output schema guarantee removed." };
  if (path.includes("/properties/"))
    return {
      severity: removed && output ? "breaking" : added ? "info" : "warning",
      note: removed
        ? "Schema property removed; review consumers and required fields."
        : "Schema property added; required-field rules are compared separately.",
    };
  return {
    severity: "warning",
    note: "Contract literal changed; manual review required.",
  };
}

export function compareMcpSnapshots(
  baseline: SchemaMap,
  current: SchemaMap,
): ContractComparison {
  if (!isMcpSnapshot(baseline) || !isMcpSnapshot(current))
    return {
      verdict: "review",
      limitations: [
        "Legacy or unknown MCP snapshot format. Explicitly recapture the baseline before comparison.",
      ],
      changes: [
        {
          path: FORMAT_KEY,
          kind: "type_changed",
          from: baseline[FORMAT_KEY] ?? "legacy shape inference",
          to: current[FORMAT_KEY] ?? "unknown",
          severity: "warning",
          note: "MCP baseline recapture required; old fingerprints did not retain schema literals.",
        },
      ],
    };
  const limitations = [
    ...new Set(
      [...Object.keys(baseline), ...Object.keys(current)]
        .filter((path) => COMPLEX_KEYS.has(path.split("/").at(-1) ?? ""))
        .map(
          (path) =>
            `Unsupported composition/reference semantics at ${path}; no universal compatibility claim.`,
        ),
    ),
  ];
  const changes: SchemaChange[] = [];
  const paths = new Set([...Object.keys(baseline), ...Object.keys(current)]);
  for (const path of [...paths].sort()) {
    if (path === FORMAT_KEY || baseline[path] === current[path]) continue;
    const from = baseline[path],
      to = current[path];
    const toolRoot = path.split("/").slice(0, 3).join("/");
    changes.push({
      path,
      from: from ?? null,
      to: to ?? null,
      kind:
        from === undefined
          ? "added"
          : to === undefined
            ? "removed"
            : "type_changed",
      ...(baseline[toolRoot] === undefined && current[toolRoot] !== undefined
        ? {
            severity: "info" as const,
            note: "New tool contract; existing tool contracts are unchanged.",
          }
        : classify(path, from, to, baseline)),
    });
  }
  return {
    changes,
    limitations,
    verdict: changes.some((change) => change.severity === "breaking")
      ? "breaking"
      : limitations.length ||
          changes.some((change) => change.severity === "warning")
        ? "review"
        : "compatible",
  };
}

export function compareMcpTools(
  before: McpToolContract[],
  after: McpToolContract[],
): ContractComparison {
  return compareMcpSnapshots(snapshotMcpTools(before), snapshotMcpTools(after));
}
