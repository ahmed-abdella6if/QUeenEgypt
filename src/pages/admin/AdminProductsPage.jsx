import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CookingPot, CheckCircle2 } from "lucide-react";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import DataState from "../../components/ui/DataState";
import Modal from "../../components/ui/Modal";
import { useAdminProducts } from "../../hooks/useAdminProducts";
import { useAdminCategories } from "../../hooks/useAdminCategories";
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { updateProduct, deleteProduct, ADMIN_PRODUCTS_PAGE_SIZE } from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { formatPrice } from "../../utils/money";
import { adminErrorKey } from "../../utils/adminErrors";

const selectClass =
  "rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2 text-sm " +
  "text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none";

export default function AdminProductsPage() {
  const { t, lang, localizedPath } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const { categories } = useAdminCategories();
  const location = useLocation();
  const navigate = useNavigate();

  const [notice, setNotice] = useState(
    location.state?.productAdded || location.state?.productUpdated ? location.state : null
  );

  useEffect(() => {
    if (!location.state?.productAdded && !location.state?.productUpdated) return;
    navigate(location.pathname + location.search, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const search = searchParams.get("search") || "";
  const categorySlug = searchParams.get("category") || "";
  const activeFilter = searchParams.get("active") || "";
  const stockFilter = searchParams.get("stock") || "";
  const page = Number(searchParams.get("page") || 0);

  const [searchInput, setSearchInput] = useState(search);
  const debouncedSearch = useDebouncedValue(searchInput, 400);
  const [reloadToken, setReloadToken] = useState(0);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleteError, setDeleteError] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const filters = useMemo(
    () => ({
      search,
      categorySlug: categorySlug || undefined,
      activeFilter: activeFilter || undefined,
      stockFilter: stockFilter || undefined,
    }),
    [search, categorySlug, activeFilter, stockFilter]
  );

  const { products, count, loading, error } = useAdminProducts(filters, page, reloadToken);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("page");
    setSearchParams(next, { replace: true });
  };

  const goToPage = (nextPage) => {
    const next = new URLSearchParams(searchParams);
    next.set("page", String(nextPage));
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed === search) return;
    updateParam("search", trimmed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const toggleActive = async (product) => {
    await updateProduct(product.id, { isActive: !product.isActive });
    setReloadToken((token) => token + 1);
  };

  const openDeleteConfirm = (product) => {
    setPendingDelete(product);
    setDeleteError(null);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);

    const { error: deleteErr } = await deleteProduct(pendingDelete.id);

    setDeleting(false);
    if (deleteErr) {
      setDeleteError(deleteErr);
      return;
    }
    setPendingDelete(null);
    setReloadToken((token) => token + 1);
  };

  const totalPages = Math.max(1, Math.ceil(count / ADMIN_PRODUCTS_PAGE_SIZE));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("admin.products.title")}</h1>
        <Button as={Link} to={localizedPath("/admin/products/new")}>
          {t("admin.products.addProduct")}
        </Button>
      </div>

      {notice && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-[var(--radius-sm)] bg-[var(--color-primary)]/10 px-4 py-3 text-sm text-[var(--color-ink)]">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-primary)]" strokeWidth={1.75} />
            <span>
              {t(notice.productUpdated ? "admin.products.updatedSuccess" : "admin.products.addedSuccess")}
              {notice.imageFailures > 0 && ` ${t("admin.products.addedImageFailures").replace("{count}", notice.imageFailures)}`}
              {notice.variantFailures > 0 &&
                ` ${t("admin.products.addedVariantFailures").replace("{count}", notice.variantFailures)}`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label={t("admin.common.dismiss")}
            className="shrink-0 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            &times;
          </button>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <Input
          id="admin-products-search"
          label={t("admin.products.search")}
          value={searchInput}
          onChange={(event) => setSearchInput(event.target.value)}
          className="w-56"
        />

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-ink-soft)]">{t("admin.products.categoryFilter")}</span>
          <select value={categorySlug} onChange={(event) => updateParam("category", event.target.value)} className={selectClass}>
            <option value="">{t("admin.common.all")}</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {lang === "ar" ? category.name_ar : category.name_en}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-ink-soft)]">{t("admin.products.activeFilter")}</span>
          <select value={activeFilter} onChange={(event) => updateParam("active", event.target.value)} className={selectClass}>
            <option value="">{t("admin.common.all")}</option>
            <option value="active">{t("admin.products.active")}</option>
            <option value="inactive">{t("admin.products.inactive")}</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm">
          <span className="font-medium text-[var(--color-ink-soft)]">{t("admin.products.stockFilter")}</span>
          <select value={stockFilter} onChange={(event) => updateParam("stock", event.target.value)} className={selectClass}>
            <option value="">{t("admin.common.all")}</option>
            <option value="low">{t("admin.products.lowStock")}</option>
            <option value="out">{t("admin.products.outOfStock")}</option>
          </select>
        </label>
      </div>

      <div className="mt-6">
        <DataState
          loading={loading}
          error={error}
          isEmpty={products.length === 0}
          emptyTitle={t("admin.products.emptyTitle")}
          emptyBody={t("admin.products.emptyBody")}
        >
          <div className="hidden overflow-x-auto rounded-[var(--radius-lg)] bg-[var(--color-surface)] sm:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-ink-muted)]">
                  <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnProduct")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnCategory")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnPrice")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnStock")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnStatus")}</th>
                  <th className="px-4 py-3 text-start font-medium">{t("admin.products.columnActions")}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const name = lang === "ar" ? product.name_ar : product.name_en;
                  return (
                    <tr key={product.id} className="border-b border-[var(--color-border)] last:border-0">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
                            {product.images[0] ? (
                              <img src={product.images[0].url} alt={name} className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center">
                                <CookingPot className="h-4 w-4 text-[var(--color-border-strong)]" strokeWidth={1.25} />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[var(--color-ink)]">{name}</p>
                            <div className="mt-0.5 flex gap-1">
                              {product.isNew && <Badge tone="primary">{t("common.new")}</Badge>}
                              {product.isFeatured && <Badge tone="accent">{t("admin.products.featured")}</Badge>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[var(--color-ink-muted)]">
                        {product.category ? (lang === "ar" ? product.category.name_ar : product.category.name_en) : "—"}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-ink)]">
                        {product.salePrice != null ? (
                          <span>
                            {formatPrice(product.salePrice)}{" "}
                            <span className="text-xs text-[var(--color-ink-muted)] line-through">{formatPrice(product.price)}</span>
                          </span>
                        ) : (
                          formatPrice(product.price)
                        )}
                      </td>
                      <td className="px-4 py-3 text-[var(--color-ink)]">{product.stock}</td>
                      <td className="px-4 py-3">
                        <Badge tone={product.isActive ? "primary" : "neutral"}>
                          {t(product.isActive ? "admin.products.active" : "admin.products.inactive")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 text-sm">
                          <Link
                            to={localizedPath(`/admin/products/${product.id}/edit`)}
                            className="text-[var(--color-ink)] underline-offset-2 hover:underline"
                          >
                            {t("admin.common.edit")}
                          </Link>
                          <button
                            type="button"
                            onClick={() => toggleActive(product)}
                            className="text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                          >
                            {t(product.isActive ? "admin.products.deactivate" : "admin.products.activate")}
                          </button>
                          <button
                            type="button"
                            onClick={() => openDeleteConfirm(product)}
                            className="text-[var(--color-error)] hover:underline"
                          >
                            {t("admin.common.delete")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 sm:hidden">
            {products.map((product) => {
              const name = lang === "ar" ? product.name_ar : product.name_en;
              return (
                <div key={product.id} className="flex flex-col gap-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4">
                  <div className="flex items-center gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
                      {product.images[0] ? (
                        <img src={product.images[0].url} alt={name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <CookingPot className="h-5 w-5 text-[var(--color-border-strong)]" strokeWidth={1.25} />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[var(--color-ink)]">{name}</p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {t("admin.products.columnStock")}: {product.stock}
                      </p>
                    </div>
                    <Badge tone={product.isActive ? "primary" : "neutral"}>
                      {t(product.isActive ? "admin.products.active" : "admin.products.inactive")}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Link to={localizedPath(`/admin/products/${product.id}/edit`)} className="text-[var(--color-ink)] underline-offset-2">
                      {t("admin.common.edit")}
                    </Link>
                    <button type="button" onClick={() => toggleActive(product)} className="text-[var(--color-ink-muted)]">
                      {t(product.isActive ? "admin.products.deactivate" : "admin.products.activate")}
                    </button>
                    <button type="button" onClick={() => openDeleteConfirm(product)} className="text-[var(--color-error)]">
                      {t("admin.common.delete")}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-6 flex items-center justify-center gap-3">
              <Button variant="outline" size="sm" disabled={page <= 0} onClick={() => goToPage(page - 1)}>
                {t("admin.common.previous")}
              </Button>
              <span className="text-sm text-[var(--color-ink-muted)]">
                {t("admin.common.pageOf").replace("{page}", page + 1).replace("{total}", totalPages)}
              </span>
              <Button variant="outline" size="sm" disabled={page >= totalPages - 1} onClick={() => goToPage(page + 1)}>
                {t("admin.common.next")}
              </Button>
            </div>
          )}
        </DataState>
      </div>

      <Modal open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)} title={t("admin.products.deleteConfirmTitle")}>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {t("admin.products.deleteConfirmBody").replace(
            "{name}",
            pendingDelete ? (lang === "ar" ? pendingDelete.name_ar : pendingDelete.name_en) : ""
          )}
        </p>
        {deleteError && <p className="mt-3 text-sm text-[var(--color-error)]">{t(adminErrorKey(deleteError.code))}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setPendingDelete(null)}>
            {t("admin.common.cancel")}
          </Button>
          <Button variant="dark" onClick={confirmDelete} disabled={deleting}>
            {deleting ? t("admin.common.deleting") : t("admin.common.delete")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
