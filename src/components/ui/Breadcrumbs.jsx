import { Link } from "react-router-dom";
import { ChevronRight, ChevronLeft } from "lucide-react";
import { useLanguage } from "../../context/LanguageContext";

/**
 * @param {Array<{ label: string, to?: string }>} items - last item has no `to` (current page)
 */
export default function Breadcrumbs({ items }) {
  const { isRtl } = useLanguage();
  const Separator = isRtl ? ChevronLeft : ChevronRight;

  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--color-ink-muted)]">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="flex items-center gap-1.5">
          {index > 0 && <Separator className="h-3 w-3 shrink-0" strokeWidth={1.75} />}
          {item.to ? (
            <Link to={item.to} className="hover:text-[var(--color-ink)]">
              {item.label}
            </Link>
          ) : (
            <span className="text-[var(--color-ink-soft)]" aria-current="page">
              {item.label}
            </span>
          )}
        </span>
      ))}
    </nav>
  );
}
