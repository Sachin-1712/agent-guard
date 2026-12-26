const TOOLS = ["Payments API", "Search server", "CRM API", "Docs server"] as const;
const CHANGED = 0;
const ROW = 72;

/** Four dependencies feed one check; the changed one becomes a drift event. */
export function HeroDiagram() {
  return (
    <svg
      viewBox="0 0 1040 330"
      role="img"
      aria-label="Four tools are checked by AgentGuard. The payments API has changed, so a breaking change is reported: refund.amount went from number to string."
      className="hidden w-full md:block"
    >
      {TOOLS.map((name, i) => {
        const y = 57 + i * ROW;
        const into = 111 + i * 36;
        const changed = i === CHANGED;
        return (
          <g key={name}>
            <path
              d={`M190 ${y}C290 ${y} 300 ${into} 400 ${into}`}
              fill="none"
              strokeWidth="1.5"
              strokeDasharray="8 8"
              className={`flow ${changed ? "stroke-coral" : "stroke-navy-muted"}`}
            />
            <rect x="0" y={y - 23} width="190" height="46" className={`fill-navy-raised ${changed ? "stroke-coral" : "stroke-navy-line"}`} />
            <rect x="16" y={y - 5} width="10" height="10" className={changed ? "fill-coral" : "fill-citron"} />
            <text x="40" y={y + 5.5} fontSize="16" fontWeight="500" className="fill-white">
              {name}
            </text>
          </g>
        );
      })}

      <rect x="400" y="65" width="220" height="200" className="fill-citron" />
      <path d="M489 105h-25v66h25M531 105h25v66h-25" fill="none" strokeWidth="9" className="stroke-navy" />
      <rect x="498" y="126" width="24" height="24" className="fill-navy" />
      <text x="510" y="212" textAnchor="middle" fontSize="18" fontWeight="600" className="fill-navy">
        Compare with baseline
      </text>
      <text x="510" y="236" textAnchor="middle" fontSize="14" className="fill-navy">
        structure only, never values
      </text>

      <path d="M620 165H720" fill="none" strokeWidth="1.5" strokeDasharray="8 8" className="flow stroke-coral" />
      <rect x="720" y="65" width="319" height="200" className="fill-navy-raised stroke-coral" />
      <rect x="720" y="65" width="319" height="44" className="fill-coral" />
      <text x="740" y="93" fontSize="16" fontWeight="600" className="fill-navy">
        Breaking change
      </text>
      <text x="1019" y="93" textAnchor="end" fontSize="15" className="fill-navy">
        Payments API
      </text>
      <text x="740" y="145" fontSize="16" className="fill-white font-mono">
        refund.amount
      </text>
      <text x="740" y="181" fontSize="16" className="fill-navy-muted font-mono">
        − number
      </text>
      <text x="740" y="207" fontSize="16" className="fill-coral font-mono">
        + string
      </text>
      <text x="740" y="244" fontSize="14" className="fill-navy-muted">
        The API said 61.00. The agent said $0.61.
      </text>
    </svg>
  );
}
