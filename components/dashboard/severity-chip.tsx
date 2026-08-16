import type { Severity } from "@/lib/diff";

const STYLES: Record<Severity, string> = {
  info: "border-sky-500/40 bg-sky-500/10 text-sky-300",
  warning: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  breaking: "border-red-500/40 bg-red-500/10 text-red-300",
};

export function SeverityChip({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded border px-2 py-0.5 font-mono text-xs ${STYLES[severity]}`}
    >
      {severity}
    </span>
  );
}
