export function BrandMark({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect width="40" height="40" rx="12" fill="currentColor" />
      <path
        d="M11 20a9 9 0 0 1 14.6-7M29 20a9 9 0 0 1-14.6 7"
        stroke="var(--brand-cutout, #c1f68e)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        d="m21 10 5 3-3 5M19 30l-5-3 3-5"
        stroke="var(--brand-cutout, #c1f68e)"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function Brand({ compact = false }) {
  return (
    <div className={`brand ${compact ? 'compact' : ''}`}>
      <BrandMark />
      <span>
        origin<span className="brand-period">.</span>
      </span>
    </div>
  );
}
