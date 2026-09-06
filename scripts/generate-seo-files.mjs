// Generates public/sitemap.xml + public/robots.txt at BUILD time (run as
// the "prebuild" npm script, before `vite build` copies public/ into
// dist/). This is a Vite SPA with no server runtime — there's nowhere to
// serve a live, per-request sitemap from — so "regenerate on every build/
// deploy" is the practical, safe approach for this architecture. It's
// accurate as of the last deploy, not live-per-second.
//
// Queries the exact same public data the anon key can already read at
// runtime (active categories/products only, via the same RLS policies
// every storefront visitor's browser uses) — nothing privileged here.
import { createClient } from "@supabase/supabase-js";
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)));

// No `dotenv` dependency in this project — `.env` is a handful of
// KEY=VALUE lines, so a few lines of manual parsing is simpler than adding
// one. Platform env vars (e.g. set in Vercel) still win if already present.
function loadDotEnv() {
  const path = join(rootDir, ".env");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
loadDotEnv();

// SITE_URL is a plain Node-side build variable (no VITE_ prefix — it's
// never read by browser code) and must be set to the real production
// domain before deploying. Falls back to a clearly-fake placeholder so a
// local/CI build without it still produces valid, well-formed XML rather
// than failing outright.
const SITE_URL = (process.env.SITE_URL || "https://queenegyptstore.example.com").replace(/\/+$/, "");
if (!process.env.SITE_URL) {
  console.warn(
    "[generate-seo-files] SITE_URL is not set — using a placeholder domain " +
      `(${SITE_URL}). Set SITE_URL in your deployment environment (e.g. Vercel) ` +
      "to the real production domain before going live, then rebuild."
  );
}

const STATIC_PATHS = ["/", "/shop", "/about-us", "/contact-us"];

async function fetchDynamicPaths() {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    console.warn("[generate-seo-files] Supabase env vars not set — sitemap will only include static pages.");
    return [];
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey);
  const paths = [];

  const { data: categories, error: categoriesError } = await supabase
    .from("categories")
    .select("slug")
    .eq("is_active", true);
  if (categoriesError) {
    console.warn("[generate-seo-files] Failed to fetch categories:", categoriesError.message);
  } else {
    for (const { slug } of categories ?? []) paths.push(`/product/${slug}`);
  }

  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("slug, categories!inner ( slug )")
    .eq("is_active", true);
  if (productsError) {
    console.warn("[generate-seo-files] Failed to fetch products:", productsError.message);
  } else {
    for (const product of products ?? []) {
      if (!product.categories?.slug) continue;
      paths.push(`/product/${product.categories.slug}/${product.slug}`);
    }
  }

  return paths;
}

function buildSitemap(paths) {
  const urlEntries = paths
    .map((path) => {
      const suffix = path === "/" ? "" : path;
      const enUrl = `${SITE_URL}/en${suffix}`;
      const arUrl = `${SITE_URL}/ar${suffix}`;
      // Each language version is its own <url>, cross-linked via hreflang
      // alternates — the standard bilingual-sitemap pattern, avoids any
      // duplicate-content ambiguity between /en/... and /ar/....
      return [enUrl, arUrl]
        .map(
          (loc) => `  <url>
    <loc>${loc}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${enUrl}" />
    <xhtml:link rel="alternate" hreflang="ar" href="${arUrl}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="${enUrl}" />
  </url>`
        )
        .join("\n");
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlEntries}
</urlset>
`;
}

function buildRobotsTxt() {
  const disallowed = ["/account", "/admin", "/checkout", "/cart", "/order-success", "/login", "/register", "/forgot-password", "/reset-password"];
  const disallowLines = ["en", "ar"]
    .flatMap((lang) => disallowed.map((path) => `Disallow: /${lang}${path}`))
    .join("\n");

  return `User-agent: *
${disallowLines}
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
`;
}

const dynamicPaths = await fetchDynamicPaths();
const allPaths = [...STATIC_PATHS, ...dynamicPaths];

writeFileSync(join(rootDir, "public", "sitemap.xml"), buildSitemap(allPaths));
writeFileSync(join(rootDir, "public", "robots.txt"), buildRobotsTxt());

console.log(`[generate-seo-files] Wrote sitemap.xml (${allPaths.length} paths x 2 languages) and robots.txt.`);
