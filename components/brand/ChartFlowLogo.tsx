type LogoProps = {
  className?: string
}

/**
 * Original ChartFlow mark — three ascending candles with wicks.
 * Uses currentColor so it adapts to light/dark surfaces.
 */
export default function ChartFlowLogo({ className = 'w-5 h-5' }: LogoProps) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M5 8v5M16 4v6M27 1v6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.55"
      />
      <rect x="2.5" y="13" width="5" height="13" rx="1.2" fill="currentColor" opacity="0.45" />
      <rect x="13.5" y="10" width="5" height="16" rx="1.2" fill="currentColor" opacity="0.75" />
      <rect x="24.5" y="7" width="5" height="19" rx="1.2" fill="currentColor" />
      <path
        d="M2.5 28.5h27"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.35"
      />
    </svg>
  )
}
