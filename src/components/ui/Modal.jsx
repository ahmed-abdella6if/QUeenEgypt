import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../../context/LanguageContext";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shared foundation for a centered modal, a slide-in drawer (cart, mobile
 * nav), and a full-width top panel (search). `variant="drawer"` anchors to
 * the reading-direction-aware side by default; pass `side="start"|"end"`
 * to pin it explicitly (e.g. mobile nav and cart opening from opposite
 * sides of the same screen).
 *
 * Rendered via a portal into document.body — a modal is only ever a
 * React-tree descendant of whatever opens it, never a DOM descendant. That
 * matters beyond styling: a modal containing its own <form> (add/edit
 * dialogs) would otherwise become invalid, silently-broken nested-<form>
 * markup whenever it's opened from a page that itself renders inside a
 * <form> (e.g. the admin product page's per-size/per-color dialogs).
 */
export default function Modal({ open, onClose, title, children, variant = "modal", side }) {
  const { t, isRtl } = useLanguage();
  const panelRef = useRef(null);
  const previouslyFocusedRef = useRef(null);

  // `onClose` is passed as a fresh inline arrow function by every caller
  // (e.g. `onClose={() => setModalOpen(false)}`), so it's a new reference
  // on every parent re-render — including one triggered by typing a single
  // character into a field inside this very modal. Keeping it in the main
  // effect's dependency array (as an earlier version of this file did) made
  // that effect re-run on every keystroke, which re-ran the focus-on-open
  // logic below and yanked focus back to the dialog's first focusable
  // element (the header's ✕ button) — so a field's input never kept focus
  // past one character. Reading the latest onClose through a ref instead
  // lets Escape always call the current one without the effect itself
  // needing to depend on it.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;

    // A portaled dialog leaves the page's own content still tabbable behind
    // it unless focus is deliberately moved in (and Tab is kept inside)
    // while open, then returned to whatever opened it on close. This only
    // needs to happen once per open — not on every re-render — hence `open`
    // is this effect's only dependency.
    previouslyFocusedRef.current = document.activeElement;
    const firstFocusable = panelRef.current?.querySelector(FOCUSABLE_SELECTOR);
    (firstFocusable ?? panelRef.current)?.focus();

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onCloseRef.current?.();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;

      const focusable = Array.from(panelRef.current.querySelectorAll(FOCUSABLE_SELECTOR));
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
      previouslyFocusedRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const resolvedSide = side ?? (isRtl ? "start" : "end");
  const drawerSide = resolvedSide === "start" ? "start-0" : "end-0";

  const panelClass =
    variant === "drawer"
      ? `absolute top-0 ${drawerSide} flex h-full w-full max-w-sm flex-col bg-[var(--color-surface)] shadow-[var(--shadow-lifted)]
         animate-[qe-slide-in_0.25s_var(--ease-standard)]`
      : variant === "top"
        ? `absolute inset-x-0 top-0 w-full bg-[var(--color-surface)] shadow-[var(--shadow-lifted)]
           animate-[qe-fade-down_0.2s_var(--ease-standard)]`
        : "relative m-auto w-full max-w-md rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6 shadow-[var(--shadow-lifted)]";

  return createPortal(
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <button
        aria-label={t("common.close")}
        onClick={onClose}
        className="absolute inset-0 bg-[var(--color-ink)]/40"
      />
      <div ref={panelRef} className={panelClass} tabIndex={-1}>
        <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border)] p-5">
          <h3 className="text-lg text-[var(--color-ink)]">{title}</h3>
          <button
            onClick={onClose}
            aria-label={t("common.close")}
            className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            ✕
          </button>
        </div>
        <div className={variant === "top" ? "p-5 max-h-[70vh] overflow-y-auto" : variant === "drawer" ? "flex-1 overflow-y-auto p-5" : "p-5"}>
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
