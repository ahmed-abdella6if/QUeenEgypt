import { useEffect } from "react";
import { useLanguage } from "../context/LanguageContext";

// Every tag this hook adds carries this marker so it — and only it — gets
// cleared before the next page's tags go in. Nothing else in <head> (the
// static charset/viewport/theme-color/font links from index.html) is ever
// touched.
const MANAGED_ATTR = "data-seo-managed";

function clearManagedTags() {
  document.head.querySelectorAll(`[${MANAGED_ATTR}]`).forEach((el) => el.remove());
}

function addMeta(name, content, { property = false } = {}) {
  if (!content) return;
  const el = document.createElement("meta");
  el.setAttribute(property ? "property" : "name", name);
  el.setAttribute("content", content);
  el.setAttribute(MANAGED_ATTR, "true");
  document.head.appendChild(el);
}

function addLink(rel, href, extra = {}) {
  if (!href) return;
  const el = document.createElement("link");
  el.setAttribute("rel", rel);
  el.setAttribute("href", href);
  for (const [key, value] of Object.entries(extra)) el.setAttribute(key, value);
  el.setAttribute(MANAGED_ATTR, "true");
  document.head.appendChild(el);
}

/**
 * Sets this page's <head> metadata: title, description, canonical + hreflang
 * alternates, Open Graph, optional JSON-LD, optional noindex.
 *
 * This is a client-rendered SPA (no SSR) — these tags land in <head> after
 * JS runs. Googlebot and other modern crawlers execute JS and index them
 * correctly; a plain non-JS fetch (curl, some social-media unfurlers) will
 * not see them. That's a real, disclosed limitation of this architecture,
 * not a bug in this hook.
 *
 * @param {object} options
 * @param {string} [options.title] - full, already-localized <title> text
 * @param {string} [options.description]
 * @param {string} [options.path] - un-localized path, e.g. "/shop" or "/"
 *   (no /en or /ar prefix) — used to build the canonical + hreflang URLs
 *   for this exact page in both languages. Omit for pages that shouldn't
 *   be canonicalized (still sets title/description/noindex if given).
 * @param {string} [options.image] - root-relative or absolute OG image URL
 * @param {"website"|"product"} [options.type]
 * @param {boolean} [options.noindex] - emits <meta name="robots" content="noindex, nofollow">
 * @param {object|null} [options.jsonLd] - one JSON-LD object to embed as <script type="application/ld+json">
 */
export function useSeo({ title, description, path, image, type = "website", noindex = false, jsonLd = null } = {}) {
  const { lang } = useLanguage();
  const jsonLdString = jsonLd ? JSON.stringify(jsonLd) : null;

  useEffect(() => {
    if (title) document.title = title;

    const origin = window.location.origin;
    const suffix = path == null ? null : path === "/" ? "" : path;
    const canonicalUrl = suffix == null ? null : `${origin}/${lang}${suffix}`;

    addMeta("description", description);
    addMeta("robots", noindex ? "noindex, nofollow" : "index, follow");

    if (suffix != null) {
      addLink("canonical", canonicalUrl);
      addLink("alternate", `${origin}/en${suffix}`, { hreflang: "en" });
      addLink("alternate", `${origin}/ar${suffix}`, { hreflang: "ar" });
      addLink("alternate", `${origin}/en${suffix}`, { hreflang: "x-default" });
    }

    addMeta("og:title", title, { property: true });
    addMeta("og:description", description, { property: true });
    addMeta("og:type", type, { property: true });
    addMeta("og:url", canonicalUrl, { property: true });
    addMeta("og:locale", lang === "ar" ? "ar_EG" : "en_US", { property: true });
    if (image) addMeta("og:image", image.startsWith("http") ? image : `${origin}${image}`, { property: true });

    if (jsonLdString) {
      const script = document.createElement("script");
      script.type = "application/ld+json";
      script.setAttribute(MANAGED_ATTR, "true");
      script.textContent = jsonLdString;
      document.head.appendChild(script);
    }

    return clearManagedTags;
  }, [title, description, path, image, type, noindex, jsonLdString, lang]);
}
