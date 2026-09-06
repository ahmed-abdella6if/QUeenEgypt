import { useState } from "react";
import { ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Modal from "../ui/Modal";
import {
  createProductSetItem,
  updateProductSetItem,
  deleteProductSetItem,
  replaceProductSetItemOptions,
} from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { adminErrorKey } from "../../utils/adminErrors";

const EMPTY_FORM = { label_en: "", label_ar: "", optionsText: "" };

function parseOptionsText(text) {
  return text
    .split(",")
    .map((label) => label.trim())
    .filter(Boolean);
}

// `items.length` breaks once an item has ever been deleted and existing
// sort_order values are no longer a contiguous 0..length-1 run — a new
// item could then collide with the DB's unique (product_id, sort_order)
// index. Basing it on the max existing value instead is safe regardless
// of gaps (see the identical fix in AdminProductSizeManager/ColorManager).
function nextSortOrder(items) {
  return items.reduce((max, item) => Math.max(max, item.sortOrder ?? -1), -1) + 1;
}

/**
 * Lets an admin describe what's physically included in a multi-piece
 * product (a boxed set — pot + oven tray + frying pan + kanaka set, etc.)
 * as an ordered, bilingual list — see product_set_items. Purely
 * descriptive: no price or stock of its own, same non-transactional role
 * product_colors already plays. The set itself stays one product with one
 * price and one stock count (how many boxed sets exist); this only
 * controls how its contents are displayed on Product Details.
 *
 * Two modes, exactly mirroring AdminProductSizeManager/ColorManager:
 * - Editing (`productId` given): every add/edit/delete/reorder calls
 *   adminService immediately.
 * - Adding (`productId` is null): items are staged locally (plain
 *   objects, no backend calls) and reported via the same onItemsChange —
 *   the parent creates them for real right after the product itself is
 *   created.
 */
export default function AdminProductSetItemsManager({ productId, items, onItemsChange }) {
  const { t, lang } = useLanguage();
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

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm({
      label_en: item.label_en,
      label_ar: item.label_ar,
      optionsText: (item.options ?? []).map((option) => option.label).join(", "),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleChange = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  function validate() {
    if (!form.label_en.trim() || !form.label_ar.trim()) return "invalidLabel";
    return null;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    // A portal (see Modal) escapes the DOM tree but NOT React's synthetic
    // event tree — this form is still logically nested inside the product
    // form's own <form onSubmit>, so without this, submitting an item
    // would also bubble up and submit the whole product page.
    event.stopPropagation();

    const validationError = validate();
    if (validationError) {
      setFormError({ code: validationError });
      return;
    }

    const payload = { label_en: form.label_en, label_ar: form.label_ar };
    const optionLabels = parseOptionsText(form.optionsText);

    if (isStaged) {
      // No real id exists yet to attach options to — stage them locally,
      // shaped the same {label} way a persisted option already comes back
      // (see replaceProductSetItemOptions) so the list/edit rendering below
      // doesn't need to know staged from live. The parent creates both for
      // real (item, then its options) right after the product is created.
      const stagedOptions = optionLabels.map((label) => ({ label }));
      onItemsChange(
        editingId
          ? items.map((item) => (item.id === editingId ? { ...item, ...payload, options: stagedOptions } : item))
          : [
              ...items,
              { id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...payload, options: stagedOptions },
            ]
      );
      setModalOpen(false);
      return;
    }

    setSaving(true);
    setFormError(null);

    const { data, error } = editingId
      ? await updateProductSetItem(editingId, payload)
      : await createProductSetItem(productId, { ...payload, sortOrder: nextSortOrder(items) });

    if (error) {
      setSaving(false);
      setFormError(error);
      return;
    }

    const { data: optionsData, error: optionsError } = await replaceProductSetItemOptions(data.id, optionLabels);
    setSaving(false);

    if (optionsError) {
      setFormError(optionsError);
      return;
    }

    const savedItem = { ...data, options: optionsData };
    onItemsChange(editingId ? items.map((item) => (item.id === editingId ? savedItem : item)) : [...items, savedItem]);
    setModalOpen(false);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;

    if (isStaged) {
      onItemsChange(items.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    const { error } = await deleteProductSetItem(pendingDelete.id);

    setDeleting(false);
    if (error) {
      setDeleteError(error);
      return;
    }
    onItemsChange(items.filter((item) => item.id !== pendingDelete.id));
    setPendingDelete(null);
  };

  const moveItem = async (itemId, direction) => {
    const order = items.map((item) => item.id);
    const index = order.indexOf(itemId);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= order.length) return;

    const current = items[index];
    const other = items[targetIndex];

    const reordered = [...order];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
    onItemsChange(reordered.map((id) => items.find((item) => item.id === id)));

    if (isStaged) return; // nothing persisted yet to reorder server-side

    // Swapping two rows' sort_order can't be done concurrently (Promise.all)
    // under the unique (product_id, sort_order) index — each request's
    // target slot is still occupied by the OTHER row until it commits, so
    // BOTH updates fail. Sequential, with `current` briefly parked at a
    // safely out-of-range value, avoids the collision entirely.
    await updateProductSetItem(current.id, { sortOrder: 100000 + current.sortOrder });
    await updateProductSetItem(other.id, { sortOrder: current.sortOrder });
    await updateProductSetItem(current.id, { sortOrder: other.sortOrder });
  };

  const pendingDeleteLabel = pendingDelete ? (lang === "ar" ? pendingDelete.label_ar : pendingDelete.label_en) : "";

  return (
    <div>
      {items.length === 0 ? (
        <p className="text-sm text-[var(--color-ink-muted)]">{t("admin.products.noSetItems")}</p>
      ) : (
        <div className="flex flex-col divide-y divide-[var(--color-border)] rounded-[var(--radius-sm)] border border-[var(--color-border)]">
          {items.map((item, index) => (
            <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-[var(--color-ink)]">{item.label_en}</p>
                <p className="truncate text-xs text-[var(--color-ink-muted)]" dir="rtl">
                  {item.label_ar}
                </p>
                {item.options?.length > 0 && (
                  <p className="mt-0.5 truncate text-xs text-[var(--color-ink-muted)]">
                    {t("admin.products.setItemOptions")}: {item.options.map((option) => option.label).join(", ")}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveItem(item.id, -1)}
                  disabled={index === 0}
                  aria-label={t("admin.products.moveImageUp")}
                  className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(item.id, 1)}
                  disabled={index === items.length - 1}
                  aria-label={t("admin.products.moveImageDown")}
                  className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  className="px-2 text-sm text-[var(--color-ink)] underline-offset-2 hover:underline"
                >
                  {t("admin.common.edit")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPendingDelete(item);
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
        {t("admin.products.addSetItem")}
      </Button>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? t("admin.products.editSetItem") : t("admin.products.addSetItem")}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            id="set-item-label-en"
            label={t("admin.products.setItemLabelEn")}
            value={form.label_en}
            onChange={handleChange("label_en")}
            placeholder={t("admin.products.setItemLabelPlaceholder")}
            required
          />
          <Input
            id="set-item-label-ar"
            label={t("admin.products.setItemLabelAr")}
            value={form.label_ar}
            onChange={handleChange("label_ar")}
            dir="rtl"
            required
          />
          <div>
            <Input
              id="set-item-options"
              label={t("admin.products.setItemOptions")}
              value={form.optionsText}
              onChange={handleChange("optionsText")}
              placeholder="20, 22, 24, 28"
            />
            <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">{t("admin.products.setItemOptionsHint")}</p>
          </div>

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

      <Modal open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)} title={t("admin.products.deleteSetItemConfirmTitle")}>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {t("admin.products.deleteSetItemConfirmBody").replace("{label}", pendingDeleteLabel)}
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
