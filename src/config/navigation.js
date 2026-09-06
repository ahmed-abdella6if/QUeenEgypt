// Category links are no longer hardcoded here — they come from the real
// `categories` table (see src/services/categoryService.js) as of Stage 3,
// via useCategories(). This file only holds the three non-catalog items.
export const STATIC_NAV_ITEMS = {
  home: { key: "home", labelKey: "nav.home", path: "/" },
  shop: { key: "shop", labelKey: "nav.shop", path: "/shop" },
  aboutUs: { key: "about-us", labelKey: "nav.aboutUs", path: "/about-us" },
  contactUs: { key: "contact-us", labelKey: "nav.contactUs", path: "/contact-us" },
};

/**
 * Builds the full nav item list in brand order: Home, then each active
 * category (bilingual name from the DB, path built from its slug — never
 * its id), then Shop, About Us, then Contact Us.
 * @param {Array<{slug: string, name_en: string, name_ar: string}>} categories
 */
export function buildNavItems(categories) {
  const categoryItems = categories.map((category) => ({
    key: category.slug,
    label_en: category.name_en,
    label_ar: category.name_ar,
    path: `/product/${category.slug}`,
  }));

  return [
    STATIC_NAV_ITEMS.home,
    ...categoryItems,
    STATIC_NAV_ITEMS.shop,
    STATIC_NAV_ITEMS.aboutUs,
    STATIC_NAV_ITEMS.contactUs,
  ];
}
