/**
 * Simple pulse skeleton grid — used wherever product/category data is
 * fetching in later stages. Kept quiet and brief-compliant (no spinners
 * with brand colors spinning, which reads as generic/cheap).
 */
export default function LoadingState({ count = 4, className = "" }) {
  return (
    <div className={`grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 ${className}`}>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="animate-pulse">
          <div className="aspect-square w-full rounded-[var(--radius-md)] bg-[var(--color-surface-muted)]" />
          <div className="mt-3 h-3.5 w-3/4 rounded bg-[var(--color-surface-muted)]" />
          <div className="mt-2 h-3.5 w-1/3 rounded bg-[var(--color-surface-muted)]" />
        </div>
      ))}
    </div>
  );
}
