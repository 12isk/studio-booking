// Wordmark + a flat mark: two tape reels. One solid colour, no gradient.
export function Logo({ name, className = "" }: { name: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[17px] font-medium leading-none tracking-[-0.01em] ${className}`}>
      <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
        <circle cx="5.5" cy="10" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="14.5" cy="10" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="5.5" cy="10" r="1.25" fill="currentColor" />
        <circle cx="14.5" cy="10" r="1.25" fill="currentColor" />
      </svg>
      {name}
    </span>
  );
}

// The signature: a small REC light, only for what is live right now.
export function RecDot({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`inline-block size-2 shrink-0 rounded-full bg-rec ${className}`} />;
}
