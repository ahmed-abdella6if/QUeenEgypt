import { useRef, useState } from "react";
import { ArrowUp, ArrowDown, Trash2, Upload } from "lucide-react";
import { uploadProductImage, deleteProductImage, reorderProductImages } from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { adminErrorKey } from "../../utils/adminErrors";

/**
 * Two modes depending on whether a real product exists yet:
 *
 * - Editing (`productId` given): every add/delete/reorder calls
 *   adminService immediately and reports the new list via onImagesChange.
 * - Adding (`productId` is null): nothing can actually be uploaded yet
 *   (product_images.product_id is NOT NULL), so selected files are staged
 *   locally as File objects with an object-URL preview and reported via
 *   onStagedFilesChange instead. AdminProductFormPage uploads them for real
 *   right after the product is created, so "add product" + "add its
 *   photos" is one Save action instead of two separate steps.
 *
 * `colorId` (optional): when set, this instance manages one color's own
 * photo gallery instead of the product's general one — same table, same
 * bucket, same everything, just scoped (see product_images.color_id).
 * Colors are only ever managed in edit mode, where a color already has a
 * real id by the time its gallery renders, so the staged-files path above
 * never applies here — a colorId'd instance is always in the "live" branch.
 */
export default function ProductImageManager({ productId, images, onImagesChange, stagedFiles = [], onStagedFilesChange, colorId = null }) {
  const { t } = useLanguage();
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const isStaged = !productId;
  const items = isStaged ? stagedFiles.map((staged) => ({ id: staged.id, url: staged.previewUrl })) : images;

  const handleFileSelect = async (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    if (isStaged) {
      const newlyStaged = files.map((file) => ({
        id: `staged-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      onStagedFilesChange([...stagedFiles, ...newlyStaged]);
      return;
    }

    setUploading(true);
    setError(null);

    let nextImages = images;
    for (const file of files) {
      const { data, error: uploadError } = await uploadProductImage(productId, file, colorId);
      if (uploadError) {
        setError(uploadError);
        break;
      }
      nextImages = [...nextImages, data];
    }

    setUploading(false);
    onImagesChange(nextImages);
  };

  const handleDelete = async (item) => {
    setError(null);

    if (isStaged) {
      const staged = stagedFiles.find((entry) => entry.id === item.id);
      if (staged) URL.revokeObjectURL(staged.previewUrl);
      onStagedFilesChange(stagedFiles.filter((entry) => entry.id !== item.id));
      return;
    }

    const { error: deleteError } = await deleteProductImage(item);
    if (deleteError) {
      setError(deleteError);
      return;
    }
    onImagesChange(images.filter((existing) => existing.id !== item.id));
  };

  const moveImage = async (itemId, direction) => {
    if (isStaged) {
      const order = stagedFiles.map((entry) => entry.id);
      const index = order.indexOf(itemId);
      const targetIndex = index + direction;
      if (targetIndex < 0 || targetIndex >= order.length) return;
      const reordered = [...stagedFiles];
      [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];
      onStagedFilesChange(reordered);
      return;
    }

    const order = images.map((image) => image.id);
    const index = order.indexOf(itemId);
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= order.length) return;

    const reordered = [...order];
    [reordered[index], reordered[targetIndex]] = [reordered[targetIndex], reordered[index]];

    setError(null);
    onImagesChange(reordered.map((id) => images.find((image) => image.id === id)));

    const { error: reorderError } = await reorderProductImages(productId, reordered, colorId);
    if (reorderError) setError(reorderError);
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {items.map((item, index) => (
          <div key={item.id} className="flex h-24 w-24 shrink-0 flex-col overflow-hidden rounded-[var(--radius-sm)] bg-[var(--color-surface-muted)]">
            <img src={item.url} alt="" className="h-16 w-full object-cover" />
            <div className="flex flex-1 items-center justify-between bg-[var(--color-surface)] px-1">
              <button
                type="button"
                onClick={() => moveImage(item.id, -1)}
                disabled={index === 0}
                aria-label={t("admin.products.moveImageUp")}
                className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
              >
                <ArrowUp className="h-3 w-3" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => handleDelete(item)}
                aria-label={t("admin.products.removeImage")}
                className="p-1 text-[var(--color-error)]"
              >
                <Trash2 className="h-3 w-3" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => moveImage(item.id, 1)}
                disabled={index === items.length - 1}
                aria-label={t("admin.products.moveImageDown")}
                className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-30"
              >
                <ArrowDown className="h-3 w-3" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        ))}

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
          className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1.5 rounded-[var(--radius-sm)] border border-dashed
            border-[var(--color-border-strong)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] disabled:opacity-50"
        >
          <Upload className="h-5 w-5" strokeWidth={1.5} />
          <span className="text-xs">{uploading ? t("admin.products.uploading") : t("admin.products.addImage")}</span>
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handleFileSelect} className="hidden" />
      </div>

      {isStaged && stagedFiles.length > 0 && (
        <p className="mt-2 text-xs text-[var(--color-ink-muted)]">{t("admin.products.imagesWillUploadOnSave")}</p>
      )}
      {error && <p className="mt-2 text-sm text-[var(--color-error)]">{t(adminErrorKey(error.code))}</p>}
    </div>
  );
}
