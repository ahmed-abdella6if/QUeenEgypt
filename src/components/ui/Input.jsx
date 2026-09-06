export default function Input({ label, id, error, className = "", ...props }) {
  return (
    <label className="flex flex-col gap-1.5" htmlFor={id}>
      {label && (
        <span className="text-sm font-medium text-[var(--color-ink-soft)]">{label}</span>
      )}
      <input
        id={id}
        className={`w-full rounded-[var(--radius-sm)] border bg-[var(--color-surface)] px-3.5 py-2.5
          text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]
          transition-colors duration-200 ease-[var(--ease-standard)]
          ${error ? "border-[var(--color-error)]" : "border-[var(--color-border-strong)]"}
          focus:border-[var(--color-primary)] focus:outline-none
          ${className}`}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error && <span className="text-xs text-[var(--color-error)]">{error}</span>}
    </label>
  );
}
