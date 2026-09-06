import { useState } from "react";
import { Trash2 } from "lucide-react";
import Button from "../ui/Button";
import Input from "../ui/Input";
import Modal from "../ui/Modal";
import ProductImageManager from "./ProductImageManager";
import { createProductColor, updateProductColor, deleteProductColor } from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { adminErrorKey } from "../../utils/adminErrors";

const EMPTY_FORM = { label: "", swatchHex: "" };
const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

// `colors.length` breaks once a color has ever been deleted (or came from
// the staged-creation path) and existing sort_order values are no longer a
// contiguous 0..length-1 run — a new color could then collide with the DB's
// unique (product_id, sort_order) index. Basing it on the max existing
// value instead is safe regardless of gaps.
function nextSortOrder(items) {
  return items.reduce((max, item) => Math.max(max, item.sortOrder ?? -1), -1) + 1;
}

/**
 * Lets an admin define the colors a product comes in. A color is purely a
 * display concept — its own photos (see product_images.color_id, managed
 * here with the same ProductImageManager the general gallery uses) — it
 * never carries its own price or stock the way a size does; picking a
 * color is meant to swap the customer's product photos, not gate checkout.
 *
 * Two modes, mirroring AdminProductSizeManager/ProductImageManager:
 * - Editing (`productId` given): add/edit/delete calls adminService
 *   immediately; each color's own ProductImageManager instance uploads its
 *   photos for real right away too.
 * - Adding (`productId` is null): colors are staged locally (plain
 *   objects with a `stagedFiles` array instead of `images`) — passing the
 *   same null productId straight through to each color's
 *   ProductImageManager is what puts THAT into its own staged mode, so no
 *   separate staging logic is needed for the images themselves. The
 *   parent creates each staged color for real right after the product
 *   itself is created, then uploads its staged photos against the new
 *   color id.
 */
export default function AdminProductColorManager({ productId, colors, onColorsChange }) {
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

  const openEdit = (color) => {
    setEditingId(color.id);
    setForm({ label: color.label, swatchHex: color.swatchHex ?? "" });
    setFormError(null);
    setModalOpen(true);
  };

  const handleChange = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target.value }));

  function validate() {
    if (!form.label.trim()) return "invalidLabel";
    if (form.swatchHex.trim() && !HEX_PATTERN.test(form.swatchHex.trim())) return "invalidSwatch";
    return null;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    // A portal (see Modal) escapes the DOM tree but NOT React's synthetic
    // event tree — this form is still logically nested inside the product
    // form's own <form onSubmit>, so without this, submitting a color
    // would also bubble up and submit the whole product page.
    event.stopPropagation();

    const validationError = validate();
    if (validationError) {
      setFormError({ code: validationError });
      return;
    }

    const payload = { label: form.label, swatchHex: form.swatchHex.trim() || null };

    if (isStaged) {
      onColorsChange(
        editingId
          ? colors.map((color) => (color.id === editingId ? { ...color, ...payload } : color))
          : [...colors, { id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, ...payload, stagedFiles: [] }]
      );
      setModalOpen(false);
      return;
    }

    setSaving(true);
    setFormError(null);

    const { data, error } = editingId
      ? await updateProductColor(editingId, payload)
      : await createProductColor(productId, { ...payload, sortOrder: nextSortOrder(colors) });

    setSaving(false);
    if (error) {
      setFormError(error);
      return;
    }

    onColorsChange(
      editingId
        ? colors.map((color) => (color.id === editingId ? { ...color, ...data } : color))
        : [...colors, { ...data, images: [] }]
    );
    setModalOpen(false);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;

    if (isStaged) {
      (pendingDelete.stagedFiles ?? []).forEach((staged) => URL.revokeObjectURL(staged.previewUrl));
      onColorsChange(colors.filter((color) => color.id !== pendingDelete.id));
      setPendingDelete(null);
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    const { error } = await deleteProductColor(pendingDelete.id, pendingDelete.images);

    setDeleting(false);
    if (error) {
      setDeleteError(error);
      return;
    }
    onColorsChange(colors.filter((color) => color.id !== pendingDelete.id));
    setPendingDelete(null);
  };

  const setColorImages = (colorId) => (nextImages) => {
    onColorsChange(colors.map((color) => (color.id === colorId ? { ...color, images: nextImages } : color)));
  };

  const setColorStagedFiles = (colorId) => (nextStagedFiles) => {
    onColorsChange(colors.map((color) => (color.id === colorId ? { ...color, stagedFiles: nextStagedFiles } : color)));
  };

  return (
    <div>
      {colors.length === 0 ? (
        <p className="text-sm text-[var(--color-ink-muted)]">{t("admin.products.noColors")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          {colors.map((color) => (
            <div key={color.id} className="rounded-[var(--radius-sm)] border border-[var(--color-border)] p-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-5 w-5 shrink-0 rounded-full border border-[var(--color-border-strong)]"
                    style={{ backgroundColor: color.swatchHex || "transparent" }}
                    aria-hidden="true"
                  />
                  <p className="text-sm text-[var(--color-ink)]">{color.label}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(color)}
                    className="px-2 text-sm text-[var(--color-ink)] underline-offset-2 hover:underline"
                  >
                    {t("admin.common.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDelete(color);
                      setDeleteError(null);
                    }}
                    aria-label={t("admin.common.delete")}
                    className="p-1 text-[var(--color-error)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              <div className="mt-3">
                <ProductImageManager
                  productId={productId}
                  colorId={color.id}
                  images={color.images ?? []}
                  onImagesChange={setColorImages(color.id)}
                  stagedFiles={color.stagedFiles ?? []}
                  onStagedFilesChange={setColorStagedFiles(color.id)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <Button type="button" variant="outline" size="sm" onClick={openAdd} className="mt-3">
        {t("admin.products.addColor")}
      </Button>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingId ? t("admin.products.editColor") : t("admin.products.addColor")}>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input id="color-label" label={t("admin.products.colorLabel")} value={form.label} onChange={handleChange("label")} required />
          <Input
            id="color-swatch"
            label={t("admin.products.colorSwatch")}
            value={form.swatchHex}
            onChange={handleChange("swatchHex")}
            placeholder="#B5433A"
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

      <Modal open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)} title={t("admin.products.deleteColorConfirmTitle")}>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {t("admin.products.deleteColorConfirmBody").replace("{label}", pendingDelete?.label ?? "")}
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
