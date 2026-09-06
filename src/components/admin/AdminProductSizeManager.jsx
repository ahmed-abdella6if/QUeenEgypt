import { useState } from "react";
import { ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Modal from "../ui/Modal";
import { createProductSize, updateProductSize, deleteProductSize } from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { adminErrorKey } from "../../utils/adminErrors";
import { formatPrice } from "../../utils/money";

const EMPTY_FORM = { label: "", price: "", salePrice: "", stock: "0" };

// `sizes.length` breaks once a size has ever been deleted and existing
// sort_order values are no longer a contiguous 0..length-1 run — a new size
// could then collide with the DB's unique (product_id, sort_order) index.
// Basing it on the max existing value instead is safe regardless of gaps.
function nextSortOrder(items) {
  return items.reduce((max, item) => Math.max(max, item.sortOrder ?? -1), -1) + 1;
}

/**
 * Lets an admin define the sizes a product comes in (e.g. 20/22/24/26/28
 * for a pot) — the set is different per product, so this manages it per
 * product rather than against a fixed global list. Each size carries its
 * own price/sale price/stock (see product_sizes) — once a product has
 * sizes, a size is what the customer's price and stock come from, not the
 * product row's own price/stock.
 *
 * Two modes, exactly mirroring ProductImageManager:
 * - Editing (`productId` given): every add/edit/delete/reorder calls
 *   adminService immediately.
 * - Adding (`productId` is null): product_sizes.product_id is NOT NULL and
 *   no row exists yet, so sizes are staged locally (plain objects, no
 *   backend calls) and reported via the same onSizesChange — the parent
 *   creates them for real right after the product itself is created.
 */
export default function AdminProductSizeManager({ productId, sizes, onSizesChange }) {
  const { t } = useLanguage();
  const isStaged = !productId;
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (size) => {
    setEditingId(size.id);
    setForm({
      label: size.label,
      price: String(size.price),
      salePrice: size.salePrice != null ? String(size.salePrice) : "",
      stock: String(size.stock),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleChange = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  function validate() {
    if (!form.label.trim()) return "invalidLabel";

    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) return "invalidPrice";

    if (form.salePrice !== "") {
      const salePrice = Number(form.salePrice);
      if (!Number.isFinite(salePrice) || salePrice < 0 || salePrice > price) return "invalidSalePrice";
    }

    const stock = Number(form.stock);
    if (!Number.isInteger(stock) || stock < 0) return "invalidStock";

    return null;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    // A portal (see Modal) escapes the DOM tree but NOT React's synthetic
    // event tree — this form is still logically nested inside the product
    // form's own <form onSubmit>, so without this, submitting a size would
    // also bubble up and submit the whole product page.
    event.stopPropagation();

    const validationError = validate();
    if (validationError) {
      setFormError({ code: validationError });
      return;
    }

    const payload = {
      label: form.label,
      price: Number(form.price),
      salePrice: form.salePrice === "" ? null : Number(form.salePrice),
      stock: Number(form.stock),
    };

    if (isStaged) {
      onSizesChange(
        editingId
          ? sizes.map((size) => (size.id === editingId ? { ...size, ...payload } : size))
          : [...sizes, { id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...payload }]
      );
      setModalOpen(false);
      return;
    }

    setSaving(true);
    setFormError(null);

    const { data, error } = editingId
      ? await updateProductSize(editingId, payload)
      : await createProductSize(productId, { ...payload, sortOrder: nextSortOrder(sizes) });

    setSaving(false);
    if (error) {
      setFormError(error);
      return;
    }

    onSizesChange(editingId ? sizes.map((size) => (size.id === editingId ? data : size)) : [...sizes, data]);
    setModalOpen(false);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;

    if (isStaged) {
      onSizesChange(sizes.filter((size) => size.id !== pendingDelete.id));
      setPendingDelete(null);
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    const { error } = await deleteProductSize(pendingDelete.id);

    setDeleting(false);
    if (error) {
      setDeleteError(error);
      return;
    }
    onSizesChange(sizes.filter((size) => size.id !== pendingDelete.id));
    setPendingDelete(null);
  };

  const moveSize = async (sizeId, direction) => {
    const order = sizes.map((size) => size.id);
    const index = order.indexOf(sizeId);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= order.length) return;

    const current = sizes[index];
    const other = sizes[targetIndex];

    const reordered = [...order];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    onSizesChange(reordered.map((id) => sizes.find((size) => size.id === id)));

    if (isStaged) return; // nothing persisted yet to reorder server-side

    // Swapping two rows' sort_order can't be done concurrently (Promise.all)
    // under the unique (product_id, sort_order) index — each request's
    // target slot is still occupied by the OTHER row until it commits, so
    // BOTH updates fail (confirmed live: "duplicate key value violates
    // unique constraint"). Sequential, with `current` briefly parked at a
    // safely out-of-range value, avoids the collision entirely.
    await updateProductSize(current.id, { sortOrder: 100000 + current.sortOrder });
    await updateProductSize(other.id, { sortOrder: current.sortOrder });
    await updateProductSize(current.id, { sortOrder: other.sortOrder });
  };

  return (
    <div>
      {sizes.length === 0 ? (
        <p className="text-sm text-[var(--color-ink-muted)]">{t("admin.products.noSizes")}</p>
      ) : (
        <div className="flex flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-sm)] border border-[var(--color-border)]">
          {sizes.map((size, index) => (
            <div key={size.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-[var(--color-ink)]">{size.label}</p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  {size.salePrice != null ? (
                    <>
                      <span className="text-[var(--color-accent)]">{formatPrice(size.salePrice)}</span>{" "}
                      <span className="line-through">{formatPrice(size.price)}</span>
                    </>
                  ) : (
                    formatPrice(size.price)
                  )}
                  {" · "}
                  {t("admin.products.stock")}: {size.stock}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveSize(size.id, -1)}
                  disabled={index === 0}
                  aria-label={t("admin.products.moveImageUp")}
                  className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => moveSize(size.id, 1)}
                  disabled={index === sizes.length - 1}
                  aria-label={t("admin.products.moveImageDown")}
                  className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(size)}
                  className="px-2 text-sm text-[var(--color-ink)] underline-offset-2 hover:underline"
                >
                  {t("admin.common.edit")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingDelete(size);
                    setDeleteError(null);
                  }}
                  aria-label={t("admin.common.delete")}
                  className="p-1 text-[var(--color-error)]"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Button type="button" variant="outline" size="sm" onClick={openAdd} className="mt-3">
        {t("admin.products.addSize")}
      </Button>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? t("admin.products.editSize") : t("admin.products.addSize")}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input id="size-label" label={t("admin.products.sizeLabel")} value={form.label} onChange={handleChange("label")} required />
          <Input
            id="size-price"
            type="number"
            min="0"
            step="0.01"
            label={t("admin.products.price")}
            value={form.price}
            onChange={handleChange("price")}
            required
          />
          <Input
            id="size-sale-price"
            type="number"
            min="0"
            step="0.01"
            label={t("admin.products.salePrice")}
            value={form.salePrice}
            onChange={handleChange("salePrice")}
          />
          <Input
            id="size-stock"
            type="number"
            min="0"
            step="1"
            label={t("admin.products.stock")}
            value={form.stock}
            onChange={handleChange("stock")}
            required
          />

          {formError && <p className="text-sm text-[var(--color-error)]">{t(adminErrorKey(formError.code))}</p>}

          <div className="mt-2 flex justify-end gap-3">
            <Button type="button" variant="ghost" onClick={() => setModalOpen(false)}>
              {t("admin.common.cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t("admin.common.saving") : t("admin.common.save")}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)} title={t("admin.products.deleteSizeConfirmTitle")}>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {t("admin.products.deleteSizeConfirmBody").replace("{label}", pendingDelete?.label ?? "")}
        </p>
        {deleteError && <p className="mt-3 text-sm text-[var(--color-error)]">{t(adminErrorKey(deleteError.code))}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={() => setPendingDelete(null)}>
            {t("admin.common.cancel")}
          </Button>
          <Button variant="dark" onClick={handleDelete} disabled={deleting}>
            {deleting ? t("admin.common.deleting") : t("admin.common.delete")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
