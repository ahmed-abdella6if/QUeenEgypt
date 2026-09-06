import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import LoadingState from "../../components/ui/LoadingState";
import ProductImageManager from "../../components/admin/ProductImageManager";
import AdminProductSizeManager from "../../components/admin/AdminProductSizeManager";
import AdminProductColorManager from "../../components/admin/AdminProductColorManager";
import AdminProductSetItemsManager from "../../components/admin/AdminProductSetItemsManager";
import { useAdminCategories } from "../../hooks/useAdminCategories";
import {
  getAdminProductById,
  createProduct,
  updateProduct,
  uploadProductImage,
  createProductSize,
  createProductColor,
  createProductSetItem,
  replaceProductSetItemOptions,
} from "../../services/adminService";
import { useLanguage } from "../../context/LanguageContext";
import { adminErrorKey } from "../../utils/adminErrors";
import { slugify } from "../../utils/slugify";

const EMPTY_FORM = {
  name_en: "",
  name_ar: "",
  description_en: "",
  description_ar: "",
  categoryId: "",
  sku: "",
  price: "",
  salePrice: "",
  stock: "0",
  slug: "",
  isActive: true,
  isFeatured: false,
  isNew: false,
};

const textareaClass =
  "w-full resize-none rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3.5 py-2.5 " +
  "text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] transition-colors duration-200 ease-[var(--ease-standard)] " +
  "focus:border-[var(--color-primary)] focus:outline-none";

const selectClass =
  "rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface)] px-3 py-2.5 text-sm " +
  "text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none";

/**
 * Shared add/edit form. Client-side validation here is purely UX — the
 * database's own constraints (unique slug/sku, sale_price <= price,
 * non-negative stock, slug format) are what's actually trusted; a
 * violation still comes back as a specific, translated error rather than a
 * raw Postgres message (see adminService.mapProductWriteError).
 *
 * New products stage images, sizes, and colors locally (see
 * ProductImageManager / AdminProductSizeManager / AdminProductColorManager)
 * since every one of those tables requires a real product id that doesn't
 * exist yet; on submit the product is created first, then everything
 * staged is created for real against the new id, so "add product" with
 * its photos, sizes, and colors is one Save action instead of several.
 */
export default function AdminProductFormPage() {
  const { productId } = useParams();
  const isEdit = Boolean(productId);
  const navigate = useNavigate();
  const { t, lang, localizedPath } = useLanguage();
  const { categories } = useAdminCategories();

  const [form, setForm] = useState(EMPTY_FORM);
  const [images, setImages] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [colors, setColors] = useState([]);
  const [setItems, setSetItems] = useState([]);
  const [stagedFiles, setStagedFiles] = useState([]);
  const [slugTouched, setSlugTouched] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);

  const stagedFilesRef = useRef(stagedFiles);
  const colorsRef = useRef(colors);

  useEffect(() => {
    stagedFilesRef.current = stagedFiles;
  }, [stagedFiles]);

  useEffect(() => {
    colorsRef.current = colors;
  }, [colors]);

  useEffect(() => {
    return () => {
      stagedFilesRef.current.forEach((staged) => URL.revokeObjectURL(staged.previewUrl));
      colorsRef.current.forEach((color) => (color.stagedFiles ?? []).forEach((staged) => URL.revokeObjectURL(staged.previewUrl)));
    };
  }, []);

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    setLoading(true);

    getAdminProductById(productId).then(({ data, error: fetchError }) => {
      if (cancelled) return;
      if (fetchError || !data) {
        setNotFound(true);
        setLoading(false);
        return;
      }
      setForm({
        name_en: data.name_en,
        name_ar: data.name_ar,
        description_en: data.description_en ?? "",
        description_ar: data.description_ar ?? "",
        categoryId: data.categoryId ?? "",
        sku: data.sku ?? "",
        price: String(data.price),
        salePrice: data.salePrice != null ? String(data.salePrice) : "",
        stock: String(data.stock),
        slug: data.slug,
        isActive: data.isActive,
        isFeatured: data.isFeatured,
        isNew: data.isNew,
      });
      setImages(data.images);
      setSizes(data.sizes ?? []);
      setColors(data.colors ?? []);
      setSetItems(data.setItems ?? []);
      setSlugTouched(true); // don't auto-overwrite an existing slug when the name is edited
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [isEdit, productId]);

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

  function validate() {
    if (!form.name_en.trim() || !form.name_ar.trim()) return "invalidName";
    if (!form.categoryId) return "invalidCategory";
    if (!form.slug.trim() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug.trim())) return "invalidSlug";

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
    setError(null);

    const validationError = validate();
    if (validationError) {
      setError({ code: validationError });
      return;
    }

    setSubmitting(true);
    const payload = {
      name_en: form.name_en,
      name_ar: form.name_ar,
      description_en: form.description_en,
      description_ar: form.description_ar,
      categoryId: form.categoryId,
      sku: form.sku,
      slug: form.slug,
      price: Number(form.price),
      salePrice: form.salePrice === "" ? null : Number(form.salePrice),
      stock: Number(form.stock),
      isActive: form.isActive,
      isFeatured: form.isFeatured,
      isNew: form.isNew,
    };

    const { data, error: saveError } = isEdit ? await updateProduct(productId, payload) : await createProduct(payload);

    if (saveError) {
      setSubmitting(false);
      setError(saveError);
      return;
    }

    if (!isEdit) {
      let imageFailures = 0;
      for (const staged of stagedFiles) {
        const { error: uploadError } = await uploadProductImage(data.id, staged.file);
        if (uploadError) imageFailures += 1;
        URL.revokeObjectURL(staged.previewUrl);
      }

      let variantFailures = 0;

      for (const [index, size] of sizes.entries()) {
        const { error: sizeError } = await createProductSize(data.id, {
          label: size.label,
          price: size.price,
          salePrice: size.salePrice,
          stock: size.stock,
          sortOrder: index,
        });
        if (sizeError) variantFailures += 1;
      }

      for (const [index, color] of colors.entries()) {
        const { data: colorData, error: colorError } = await createProductColor(data.id, {
          label: color.label,
          swatchHex: color.swatchHex,
          sortOrder: index,
        });

        if (colorError) {
          variantFailures += 1;
          (color.stagedFiles ?? []).forEach((staged) => URL.revokeObjectURL(staged.previewUrl));
          continue;
        }

        for (const staged of color.stagedFiles ?? []) {
          const { error: colorImageError } = await uploadProductImage(data.id, staged.file, colorData.id);
          if (colorImageError) variantFailures += 1;
          URL.revokeObjectURL(staged.previewUrl);
        }
      }

      for (const [index, item] of setItems.entries()) {
        const { data: itemData, error: itemError } = await createProductSetItem(data.id, {
          label_en: item.label_en,
          label_ar: item.label_ar,
          sortOrder: index,
        });
        if (itemError) {
          variantFailures += 1;
          continue;
        }

        if (item.options?.length > 0) {
          const { error: optionsError } = await replaceProductSetItemOptions(
            itemData.id,
            item.options.map((option) => option.label)
          );
          if (optionsError) variantFailures += 1;
        }
      }

      setSubmitting(false);
      navigate(localizedPath("/admin/products"), {
        state: { productAdded: true, imageFailures, variantFailures },
      });
      return;
    }

    setSubmitting(false);
    navigate(localizedPath("/admin/products"), { state: { productUpdated: true } });
  };

  if (loading) return <LoadingState count={1} />;

  if (notFound) {
    return (
      <div>
        <p className="text-[var(--color-ink-muted)]">{t("admin.products.notFound")}</p>
        <Link to={localizedPath("/admin/products")} className="mt-3 inline-block text-sm text-[var(--color-ink)] underline">
          {t("admin.products.title")}
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link to={localizedPath("/admin/products")} className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
        &larr; {t("admin.products.title")}
      </Link>

      <h1 className="mt-4 text-2xl text-[var(--color-ink)] sm:text-3xl">
        {isEdit ? t("admin.products.editTitle") : t("admin.products.addTitle")}
      </h1>

      <form onSubmit={handleSubmit} className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionGeneral")}</h2>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input id="product-name-en" label={t("admin.products.nameEn")} value={form.name_en} onChange={handleChange("name_en")} required />
              <Input
                id="product-name-ar"
                label={t("admin.products.nameAr")}
                value={form.name_ar}
                onChange={handleChange("name_ar")}
                dir="rtl"
                required
              />
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex flex-col gap-1.5" htmlFor="product-description-en">
                <span className="text-sm font-medium text-[var(--color-ink-soft)]">{t("admin.products.descriptionEn")}</span>
                <textarea
                  id="product-description-en"
                  value={form.description_en}
                  onChange={handleChange("description_en")}
                  rows={4}
                  className={textareaClass}
                />
              </label>
              <label className="flex flex-col gap-1.5" htmlFor="product-description-ar">
                <span className="text-sm font-medium text-[var(--color-ink-soft)]">{t("admin.products.descriptionAr")}</span>
                <textarea
                  id="product-description-ar"
                  value={form.description_ar}
                  onChange={handleChange("description_ar")}
                  rows={4}
                  dir="rtl"
                  className={textareaClass}
                />
              </label>
            </div>

            <Input id="product-slug" label={t("admin.products.slug")} value={form.slug} onChange={handleSlugChange} className="mt-4" required />
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionImages")}</h2>
            <div className="mt-4">
              <ProductImageManager
                productId={productId ?? null}
                images={images}
                onImagesChange={setImages}
                stagedFiles={stagedFiles}
                onStagedFilesChange={setStagedFiles}
              />
            </div>
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionSizes")}</h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{t("admin.products.sectionSizesHint")}</p>
            <div className="mt-4">
              <AdminProductSizeManager productId={productId ?? null} sizes={sizes} onSizesChange={setSizes} />
            </div>
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionColors")}</h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{t("admin.products.sectionColorsHint")}</p>
            <div className="mt-4">
              <AdminProductColorManager productId={productId ?? null} colors={colors} onColorsChange={setColors} />
            </div>
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionSetItems")}</h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">{t("admin.products.sectionSetItemsHint")}</p>
            <div className="mt-4">
              <AdminProductSetItemsManager productId={productId ?? null} items={setItems} onItemsChange={setSetItems} />
            </div>
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionPricing")}</h2>
            <div className="mt-4 flex flex-col gap-4">
              <label className="flex flex-col gap-1.5" htmlFor="product-category">
                <span className="text-sm font-medium text-[var(--color-ink-soft)]">{t("admin.products.category")}</span>
                <select id="product-category" value={form.categoryId} onChange={handleChange("categoryId")} className={selectClass} required>
                  <option value="">{t("admin.products.selectCategory")}</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {lang === "ar" ? category.name_ar : category.name_en}
                    </option>
                  ))}
                </select>
              </label>

              <Input id="product-sku" label={t("admin.products.sku")} value={form.sku} onChange={handleChange("sku")} />
              <Input
                id="product-price"
                type="number"
                min="0"
                step="0.01"
                label={t("admin.products.price")}
                value={form.price}
                onChange={handleChange("price")}
                required
              />
              <Input
                id="product-sale-price"
                type="number"
                min="0"
                step="0.01"
                label={t("admin.products.salePrice")}
                value={form.salePrice}
                onChange={handleChange("salePrice")}
              />
              <Input
                id="product-stock"
                type="number"
                min="0"
                step="1"
                label={t("admin.products.stock")}
                value={form.stock}
                onChange={handleChange("stock")}
                required
              />
            </div>
          </section>

          <section className="rounded-[var(--radius-lg)] bg-[var(--color-surface)] p-6">
            <h2 className="text-lg text-[var(--color-ink)]">{t("admin.products.sectionVisibility")}</h2>
            <div className="mt-4 flex flex-col gap-3">
              <label className="flex items-center gap-2.5 text-sm text-[var(--color-ink)]">
                <input type="checkbox" checked={form.isActive} onChange={handleChange("isActive")} />
                {t("admin.products.active")}
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[var(--color-ink)]">
                <input type="checkbox" checked={form.isFeatured} onChange={handleChange("isFeatured")} />
                {t("admin.products.featured")}
              </label>
              <label className="flex items-center gap-2.5 text-sm text-[var(--color-ink)]">
                <input type="checkbox" checked={form.isNew} onChange={handleChange("isNew")} />
                {t("common.new")}
              </label>
            </div>
          </section>

          {error && <p className="text-sm text-[var(--color-error)]">{t(adminErrorKey(error.code))}</p>}

          <Button type="submit" size="lg" disabled={submitting} className="justify-center">
            {submitting ? t("admin.common.saving") : t("admin.common.save")}
          </Button>
        </div>
      </form>
    </div>
  );
}
