import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CookingPot } from "lucide-react";
import Modal from "../ui/Modal";
import EmptyState from "../ui/EmptyState";
import LoadingState from "../ui/LoadingState";
import Input from "../ui/Input";
import { useLanguage } from "../../context/LanguageContext";
import { useCategories } from "../../hooks/useCategories";
import { searchProducts } from "../../services/productService";
import { getProductPath } from "../../utils/productLinks";
import { formatPrice } from "../../utils/money";
import { getThumbnailUrl } from "../../utils/imageTransform";

const DEBOUNCE_MS = 300;

export default function SearchOverlay({ open, onClose }) {
  const { t, lang, localizedPath } = useLanguage();
  const { categories } = useCategories();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [errorCode, setErrorCode] = useState(null);

  // Reset the field each time the overlay closes so it opens fresh next time.
  const handleClose = () => {
    setQuery("");
    setResults([]);
    setStatus("idle");
    onClose?.();
  };

  useEffect(() => {
    if (!query.trim()) {
      setStatus("idle");
      setResults([]);
      return undefined;
    }

    setStatus("loading");
    const timer = setTimeout(async () => {
      const { data, error } = await searchProducts(query.trim(), 6);
      if (error) {
        setErrorCode(error.code);
        setStatus("error");
      } else {
        setResults(data.products);
        setStatus("done");
      }
    }, DEBOUNCE_MS);

    return () => clearTimeout(timer);
  }, [query]);

  return (
    <Modal open={open} onClose={handleClose} title={t("nav.search")} variant="top">
      <div className="mx-auto max-w-2xl">
        <Input
          autoFocus
          id="site-search"
          aria-label={t("nav.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("search.placeholder")}
          className="text-base"
        />

        <div className="mt-6">
          {!query.trim() && (
            <div>
              <p className="mb-3 text-xs text-[var(--color-ink-muted)]">{t("search.quickLinks")}</p>
              <div className="flex flex-wrap gap-2">
                {categories.map((category) => (
                  <Link
                    key={category.slug}
                    to={localizedPath(`/product/${category.slug}`)}
                    onClick={handleClose}
                    className="rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] px-3.5 py-2 text-sm
                      text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]"
                  >
                    {lang === "ar" ? category.name_ar : category.name_en}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {query.trim() && status === "loading" && <LoadingState count={3} />}

          {query.trim() && status === "error" && (
            <EmptyState
              title={t(errorCode === "not_configured" ? "errors.notConfiguredTitle" : "errors.fetchFailedTitle")}
              body={t(errorCode === "not_configured" ? "errors.notConfiguredBody" : "errors.fetchFailedBody")}
            />
          )}

          {query.trim() && status === "done" && results.length === 0 && (
            <EmptyState
              title={t("search.noResultsTitle").replace("{query}", query)}
              body={t("search.noResultsBody")}
            />
          )}

          {query.trim() && status === "done" && results.length > 0 && (
            <ul className="flex flex-col divide-y divide-[var(--color-border)]">
              {results.map((product) => (
                <li key={product.id}>
                  <Link
                    to={localizedPath(getProductPath(product))}
                    onClick={handleClose}
                    className="flex items-center gap-4 py-3 hover:bg-[var(--color-surface-muted)]"
                  >
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
                      {product.image ? (
                        <img
                          src={getThumbnailUrl(product.image, 112)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <CookingPot className="h-6 w-6 text-[var(--color-border-strong)]" strokeWidth={1.25} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-[var(--color-ink)]">
                        {lang === "ar" ? product.name_ar : product.name_en}
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {formatPrice(product.salePrice ?? product.price)}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
