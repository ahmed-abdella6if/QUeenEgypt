/**
 * Suspense fallback shown only while a lazy-loaded route chunk is still
 * downloading (see App.jsx) — brief on a warm cache, but real on a cold
 * load or slow connection. Deliberately quiet (no branded spinner), same
 * restraint as LoadingState.jsx.
 */
export default function PageLoadingFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center py-20">
      <div className="h-8 w-8 animate-pulse rounded-full bg-[var(--color-surface-muted)]" aria-hidden="true" />
    </div>
  );
}
