export default function EmptyState({ title, body, action, className = "" }) {
  return (
    <div className={`flex flex-col items-center gap-3 py-16 text-center ${className}`}>
      <h3 className="text-lg text-[var(--color-ink)]">{title}</h3>
      {body && <p className="max-w-sm text-[var(--color-ink-muted)]">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
