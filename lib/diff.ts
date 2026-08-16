import type { SchemaMap } from "@/lib/schema";

export const SEVERITIES = ["info", "warning", "breaking"] as const;
export type Severity = (typeof SEVERITIES)[number];

export type ChangeKind = "added" | "removed" | "type_changed";

export type SchemaChange = {
  path: string;
  kind: ChangeKind;
  from: string | null;
  to: string | null;
  severity: Severity;
  note: string;
};

const RANK: Record<Severity, number> = { info: 0, warning: 1, breaking: 2 };

/**
 * A type change is only ambiguity — not a break — when one side carries no
 * real type information: a null sample, or an array we have never seen a
 * populated example of.
 */
function isAmbiguous(from: string, to: string): boolean {
  const uncertain = (t: string) =>
    t.split("|").some((part) => part === "null" || part === "unknown");
  return uncertain(from) || uncertain(to);
}

/** Compares a stored baseline against a freshly observed schema. */
export function diffSchemas(baseline: SchemaMap, current: SchemaMap): SchemaChange[] {
  const changes: SchemaChange[] = [];
  const paths = new Set([...Object.keys(baseline), ...Object.keys(current)]);

  for (const path of Array.from(paths).sort()) {
    const from = baseline[path];
    const to = current[path];

    if (from === undefined && to !== undefined) {
      changes.push({
        path,
        kind: "added",
        from: null,
        to,
        severity: "info",
        note: `field added (${to})`,
      });
      continue;
    }

    if (from !== undefined && to === undefined) {
      changes.push({
        path,
        kind: "removed",
        from,
        to: null,
        severity: "breaking",
        note: `field removed (was ${from})`,
      });
      continue;
    }

    if (from !== undefined && to !== undefined && from !== to) {
      const ambiguous = isAmbiguous(from, to);
      changes.push({
        path,
        kind: "type_changed",
        from,
        to,
        severity: ambiguous ? "warning" : "breaking",
        note: ambiguous
          ? `nullable or unconfirmed type (${from} -> ${to})`
          : `type changed (${from} -> ${to})`,
      });
    }
  }

  return changes;
}

/** Severity of a drift event is the worst change it contains. */
export function worstSeverity(changes: SchemaChange[]): Severity {
  return changes.reduce<Severity>(
    (worst, change) => (RANK[change.severity] > RANK[worst] ? change.severity : worst),
    "info"
  );
}

export function countBySeverity(changes: SchemaChange[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { info: 0, warning: 0, breaking: 0 };
  for (const change of changes) counts[change.severity] += 1;
  return counts;
}
