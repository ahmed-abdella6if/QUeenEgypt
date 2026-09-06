// Turns free text into a slug matching products/categories' own DB check
// constraint (`^[a-z0-9]+(-[a-z0-9]+)*$` in schema.sql) — lowercase ASCII
// words separated by single hyphens, no leading/trailing hyphen. Used to
// suggest a slug from the English name; the admin can still edit it.
export function slugify(text) {
  return (text || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
