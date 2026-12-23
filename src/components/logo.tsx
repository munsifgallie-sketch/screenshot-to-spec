export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="16" className="fill-primary" />
      <path
        d="M32 12l5.2 14.8L52 32l-14.8 5.2L32 52l-5.2-14.8L12 32l14.8-5.2z"
        className="fill-primary-foreground"
      />
      <circle cx="48" cy="16" r="3.5" className="fill-primary-foreground" opacity=".8" />
    </svg>
  );
}
