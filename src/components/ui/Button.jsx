const VARIANTS = {
  primary: "bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-dark)]",
  dark: "bg-[var(--color-ink)] text-[var(--color-bg)] hover:bg-[var(--color-ink-soft)]",
  outline:
    "bg-transparent text-[var(--color-ink)] border border-[var(--color-border-strong)] hover:border-[var(--color-ink)]",
  accent: "bg-[var(--color-accent)] text-white hover:brightness-95",
  ghost: "bg-transparent text-[var(--color-ink)] hover:bg-[var(--color-surface-muted)]",
};

const SIZES = {
  sm: "text-sm px-3.5 py-2",
  md: "text-sm px-5 py-2.5",
  lg: "text-base px-6 py-3",
};

/**
 * Foundation button. Deliberately restrained — no oversized shadows or
 * scale-pop on hover; a small color shift is enough for a premium brand.
 */
export default function Button({
  as: Tag = "button",
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}) {
  return (
    <Tag
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-sm)] font-medium
        transition-colors duration-200 ease-[var(--ease-standard)]
        disabled:cursor-not-allowed disabled:opacity-50
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {children}
    </Tag>
  );
}
