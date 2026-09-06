const TONES = {
  neutral: "bg-[var(--color-surface-muted)] text-[var(--color-ink-soft)]",
  primary: "bg-[var(--color-primary-light)] text-[var(--color-primary-dark)]",
  accent: "bg-[var(--color-accent-soft)]/25 text-[var(--color-accent)]",
  dark: "bg-[var(--color-ink)] text-[var(--color-bg)]",
  danger: "bg-[var(--color-error)]/10 text-[var(--color-error)]",
};

export default function Badge({ tone = "neutral", className = "", children }) {
  return (
    <span
      className={`inline-flex items-center rounded-[var(--radius-sm)] px-2.5 py-1 text-xs font-medium ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
