const VALUE_TONES = {
  neutral: "text-[var(--color-ink)]",
  accent: "text-[var(--color-accent)]",
  danger: "text-[var(--color-error)]",
};

/** One dashboard metric tile — plain card, no charts/animation, matching
 * the brief's "clean, minimal, not overly colorful" direction. `tone` only
 * colors the number, for drawing the eye to things that need attention
 * (out-of-stock counts, cancelled orders). */
export default function StatCard({ label, value, tone = "neutral" }) {
  return (
    <div className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-5">
      <p className="text-sm text-[var(--color-ink-muted)]">{label}</p>
      <p className={`mt-2 text-2xl ${VALUE_TONES[tone] ?? VALUE_TONES.neutral}`}>{value}</p>
    </div>
  );
}
