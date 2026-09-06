import { useRef, useState } from "react";
import { ArrowUp, ArrowDown, CookingPot, Trash2, Upload } from "lucide-react";
import Button from "../../components/ui/Button";
import Badge from "../../components/ui/Badge";
import Input from "../../components/ui/Input";
import Modal from "../../components/ui/Modal";
import DataState from "../../components/ui/DataState";
import { useAdminCategories } from "../../hooks/useAdminCategories";
import {
  createCategory,
  updateCategory,
  deleteCategory,
  uploadCategoryImage,
  deleteCategoryImageFile,
} from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { adminErrorKey } from "../../utils/adminErrors";
import { slugify } from "../../utils/slugify";

const EMPTY_FORM = { name_en: "", name_ar: "", slug: "", image: "", isActive: true };

// `categories.length` breaks once a category has ever been deleted and
// existing sort_order values are no longer a contiguous 0..length-1 run —
// a new category could then collide with the DB's unique sort_order index.
// Basing it on the max existing value instead is safe regardless of gaps
// (see the identical fix in AdminProductSizeManager/ColorManager).
function nextSortOrder(categories) {
  return categories.reduce((max, category) => Math.max(max, category.sort_order ?? -1), -1) + 1;
}

export default function AdminCategoriesPage() {
  const { t, lang } = useLanguage();
  const [reloadToken, setReloadToken] = useState(0);
  const { categories, loading, error } = useAdminCategories(reloadToken);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  // The image value already persisted for this category when the modal was
  // opened (empty when adding) — used only to best-effort clean up the old
  // storage file once a replacement/removal is actually saved, never before.
  const [originalImage, setOriginalImage] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const fileInputRef = useRef(null);

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setOriginalImage("");
    setSlugTouched(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (category) => {
    setEditingId(category.id);
    setForm({
      name_en: category.name_en,
      name_ar: category.name_ar,
      slug: category.slug,
      image: category.image ?? "",
      isActive: category.is_active,
    });
    setOriginalImage(category.image ?? "");
    setSlugTouched(true);
    setFormError(null);
    setModalOpen(true);
  };

  const handleImageSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadingImage(true);
    setFormError(null);
    const { data, error: uploadError } = await uploadCategoryImage(file);
    setUploadingImage(false);

    if (uploadError) {
      setFormError(uploadError);
      return;
    }
    setForm((prev) => ({ ...prev, image: data.url }));
  };

  const handleRemoveImage = () => {
    setForm((prev) => ({ ...prev, image: "" }));
  };

  const handleChange = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "name_en" && !slugTouched) next.slug = slugify(value);
      return next;
    });
  };

  const handleSlugChange = (event) => {
    setSlugTouched(true);
    setForm((prev) => ({ ...prev, slug: event.target.value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError(null);

    if (!form.name_en.trim() || !form.name_ar.trim()) {
      setFormError({ code: "invalidName" });
      return;
    }
    if (!form.slug.trim() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug.trim())) {
      setFormError({ code: "invalidSlug" });
      return;
    }

    setSaving(true);
    const { error: saveError } = editingId
      ? await updateCategory(editingId, form)
      : await createCategory({ ...form, sortOrder: nextSortOrder(categories) });
    setSaving(false);

    if (saveError) {
      setFormError(saveError);
      return;
    }

    // Only clean up the old photo once the new one is actually saved — not
    // when it's merely staged in the form, so cancelling the edit never
    // deletes a file the category is still using.
    if (originalImage && originalImage !== form.image) {
      deleteCategoryImageFile(originalImage);
    }

    setModalOpen(false);
    setReloadToken((token) => token + 1);
  };

  const toggleActive = async (category) => {
    await updateCategory(category.id, { isActive: !category.is_active });
    setReloadToken((token) => token + 1);
  };

  const moveCategory = async (categoryId, direction) => {
    const index = categories.findIndex((category) => category.id === categoryId);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const current = categories[index];
    const other = categories[targetIndex];

    // Swapping two rows' sort_order can't be done concurrently under the
    // unique sort_order index — each request's target slot is still
    // occupied by the OTHER row until it commits, so both would fail.
    // Sequential, with `current` briefly parked at a safely out-of-range
    // value, avoids the collision entirely (see the identical fix in
    // AdminProductSizeManager/SetItemsManager).
    await updateCategory(current.id, { sortOrder: 100000 + current.sort_order });
    await updateCategory(other.id, { sortOrder: current.sort_order });
    await updateCategory(current.id, { sortOrder: other.sort_order });
    setReloadToken((token) => token + 1);
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;

    setDeleting(true);
    setDeleteError(null);

    const { error } = await deleteCategory(pendingDelete.id);

    setDeleting(false);
    if (error) {
      setDeleteError(error);
      return;
    }
    setPendingDelete(null);
    setReloadToken((token) => token + 1);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("admin.categories.title")}</h1>
        <Button onClick={openAddModal}>{t("admin.categories.addCategory")}</Button>
      </div>

      <div className="mt-6">
        <DataState
          loading={loading}
          error={error}
          isEmpty={categories.length === 0}
          emptyTitle={t("admin.categories.emptyTitle")}
          emptyBody={t("admin.categories.emptyBody")}
        >
          <div className="flex flex-col gap-3">
            {categories.map((category, index) => (
              <div
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-4"
              >
                <div>
                  <p className="text-[var(--color-ink)]">{lang === "ar" ? category.name_ar : category.name_en}</p>
                  <p className="text-xs text-[var(--color-ink-muted)]">/{category.slug}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => moveCategory(category.id, -1)}
                    disabled={index === 0}
                    aria-label={t("admin.common.moveUp")}
                    className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveCategory(category.id, 1)}
                    disabled={index === categories.length - 1}
                    aria-label={t("admin.common.moveDown")}
                    className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                  <Badge tone={category.is_active ? "primary" : "neutral"}>
                    {t(category.is_active ? "admin.products.active" : "admin.products.inactive")}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => toggleActive(category)}
                    className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                  >
                    {t(category.is_active ? "admin.products.deactivate" : "admin.products.activate")}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(category)}
                    className="text-sm text-[var(--color-ink)] underline-offset-2 hover:underline"
                  >
                    {t("admin.common.edit")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingDelete(category);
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
        </DataState>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? t("admin.categories.editTitle") : t("admin.categories.addTitle")}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input id="category-name-en" label={t("admin.products.nameEn")} value={form.name_en} onChange={handleChange("name_en")} required />
          <Input
            id="category-name-ar"
            label={t("admin.products.nameAr")}
            value={form.name_ar}
            onChange={handleChange("name_ar")}
            dir="rtl"
            required
          />
          <Input id="category-slug" label={t("admin.products.slug")} value={form.slug} onChange={handleSlugChange} required />

          <div>
            <span className="text-sm font-medium text-[var(--color-ink-soft)]">{t("admin.categories.image")}</span>
            <div className="mt-1.5 flex items-center gap-3">
              {form.image ? (
                <img src={form.image} alt="" className="h-20 w-20 shrink-0 rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)] object-cover" />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
                  <CookingPot className="h-7 w-7 text-[var(--color-border-strong)]" strokeWidth={1.25} />
                </div>
              )}
              <div className="flex flex-col items-start gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                >
                  <Upload className="h-4 w-4" strokeWidth={1.5} />
                  {uploadingImage
                    ? t("admin.products.uploading")
                    : form.image
                      ? t("admin.categories.changeImage")
                      : t("admin.categories.uploadImage")}
                </Button>
                {form.image && (
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    className="text-xs text-[var(--color-error)]"
                  >
                    {t("admin.products.removeImage")}
                  </button>
                )}
              </div>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageSelect} className="hidden" />
            </div>
          </div>
          <label className="flex items-center gap-2.5 text-sm text-[var(--color-ink)]">
            <input type="checkbox" checked={form.isActive} onChange={handleChange("isActive")} />
            {t("admin.products.active")}
          </label>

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

      <Modal open={Boolean(pendingDelete)} onClose={() => setPendingDelete(null)} title={t("admin.categories.deleteConfirmTitle")}>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {t("admin.categories.deleteConfirmBody").replace(
            "{label}",
            pendingDelete ? (lang === "ar" ? pendingDelete.name_ar : pendingDelete.name_en) : ""
          )}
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
