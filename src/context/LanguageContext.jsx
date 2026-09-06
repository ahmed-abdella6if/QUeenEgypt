import { createContext, useContext, useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import en from "../i18n/en.json";
import ar from "../i18n/ar.json";

export const SUPPORTED_LANGS = ["en", "ar"];
export const DEFAULT_LANG = "en";
const STORAGE_KEY = "qe_lang";

const dictionaries = { en, ar };

const LanguageContext = createContext(null);

function resolve(dictionary, key) {
  return key
    .split(".")
    .reduce((value, part) => (value && value[part] !== undefined ? value[part] : undefined), dictionary);
}

/** First URL segment decides the language, e.g. /ar/shop -> "ar". */
export function getLangFromPath(pathname) {
  const [, first] = pathname.split("/");
  return SUPPORTED_LANGS.includes(first) ? first : DEFAULT_LANG;
}

/** Reads the visitor's last language choice, used only for the "/" redirect. */
export function getPreferredLang() {
  if (typeof window === "undefined") return DEFAULT_LANG;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  return SUPPORTED_LANGS.includes(stored) ? stored : DEFAULT_LANG;
}

/**
 * Language is derived from the URL (single source of truth), not local
 * component state — this is what lets /en and /ar be real, shareable,
 * bookmarkable routes instead of a client-side-only toggle.
 */
export function LanguageProvider({ children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const lang = getLangFromPath(location.pathname);
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    window.localStorage.setItem(STORAGE_KEY, lang);
  }, [lang, dir]);

  const value = useMemo(() => {
    const dictionary = dictionaries[lang];

    const switchTo = (nextLang) => {
      if (!SUPPORTED_LANGS.includes(nextLang) || nextLang === lang) return;
      const segments = location.pathname.split("/").filter(Boolean);
      segments[0] = nextLang;
      navigate(`/${segments.join("/")}${location.search}`);
    };

    return {
      lang,
      dir,
      isRtl: dir === "rtl",
      setLang: switchTo,
      toggleLang: () => switchTo(lang === "en" ? "ar" : "en"),
      // t("nav.shop") -> looks up the key, falls back to English, then the key itself
      t: (key) => resolve(dictionary, key) ?? resolve(en, key) ?? key,
      // localizedPath("/shop") -> "/en/shop" | "/ar/shop" — for links that
      // need to stay on the current language.
      localizedPath: (path) => `/${lang}${path.startsWith("/") ? path : `/${path}`}`,
    };
  }, [lang, dir, location.pathname, location.search, navigate]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
