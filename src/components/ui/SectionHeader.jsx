export default function SectionHeader({ title, subtitle, action, className = "" }) {
  return (
    <div className={`flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between ${className}`}>
      <div className="max-w-xl">
        <h2 className="text-2xl sm:text-3xl text-[var(--color-ink)]">{title}</h2>
        {subtitle && (
          <p className="mt-2 text-[var(--color-ink-muted)] leading-relaxed">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
