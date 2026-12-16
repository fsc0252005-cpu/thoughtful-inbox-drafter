export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg viewBox="0 0 32 32" className="size-7 shrink-0" aria-hidden="true">
        <rect width="32" height="32" rx="7" className="fill-primary" />
        <path
          d="M7 11.5 16 18l9-6.5"
          fill="none"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-primary-foreground"
        />
        <path d="M9 22h9" strokeWidth="2.4" strokeLinecap="round" className="stroke-highlight" />
      </svg>
      <span className="font-display text-lg font-semibold tracking-tight">Reply Desk</span>
    </span>
  );
}
