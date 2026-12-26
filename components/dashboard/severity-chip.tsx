import type { Severity } from "@/lib/diff";

const STYLES: Record<Severity, string> = {
  info: "border-info/40 bg-info-soft text-info",
  warning: "border-warning/40 bg-warning-soft text-warning",
  breaking: "border-breaking/40 bg-breaking-soft text-breaking",
};

export function SeverityChip({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center border px-2 py-0.5 font-mono text-xs ${STYLES[severity]}`}
    >
      {severity}
    </span>
  );
}
