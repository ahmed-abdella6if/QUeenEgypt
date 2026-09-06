// The `categories` table (see supabase/schema.sql) has no description
// column — name_en/name_ar/slug/is_active come from Supabase, but this
// short marketing copy for the homepage/category-header sections is plain
// UI content, not database content. Keyed by slug so it still applies
// correctly if a category's name changes in the DB. A category with no
// entry here just renders without the extra line — nothing breaks.
export const CATEGORY_COPY = {
  "new-granite": {
    description_en: "The latest granite-coated collection, built for everyday non-stick cooking.",
    description_ar: "أحدث تشكيلة من أواني الجرانيت، مصممة للطهي اليومي بسطح غير لاصق.",
  },
  stainless: {
    description_en: "Stainless steel cookware built for even heat and everyday durability.",
    description_ar: "أواني ستانلس ستيل مصممة لتوزيع حرارة متساوٍ ومتانة يومية.",
  },
  "granite-set": {
    description_en: "Complete granite cookware sets to outfit a kitchen in a single purchase.",
    description_ar: "أطقم جرانيت متكاملة لتجهيز المطبخ بخطوة واحدة.",
  },
  granite: {
    description_en: "Granite-coated cookware with a smooth non-stick surface for everyday cooking.",
    description_ar: "أواني مطلية بالجرانيت بسطح غير لاصق ناعم، مثالية للطهي اليومي.",
  },
  ceramic: {
    description_en: "Ceramic-coated cookware that heats evenly and stays easy to clean.",
    description_ar: "أواني مطلية بالسيراميك توزع الحرارة بالتساوي وسهلة التنظيف.",
  },
  tefal: {
    description_en: "Trusted Tefal cookware built for reliable, everyday performance.",
    description_ar: "أواني تيفال الموثوقة، مصممة لأداء يومي يمكنك الاعتماد عليه.",
  },
};

export function getCategoryDescription(slug, lang) {
  const entry = CATEGORY_COPY[slug];
  if (!entry) return "";
  return lang === "ar" ? entry.description_ar : entry.description_en;
}
