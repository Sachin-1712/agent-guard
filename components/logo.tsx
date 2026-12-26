import Link from "next/link";

/** Brackets around a watched value. Inherits the text colour around it. */
export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2.5 text-lg font-semibold tracking-tight">
      <svg width="24" height="24" viewBox="0 0 32 32" aria-hidden="true">
        <path d="M11 4H4v24h7M21 4h7v24h-7" fill="none" stroke="currentColor" strokeWidth="3" />
        <rect x="12" y="12" width="8" height="8" className="fill-citron stroke-current" strokeWidth="1.5" />
      </svg>
      AgentGuard
    </Link>
  );
}
