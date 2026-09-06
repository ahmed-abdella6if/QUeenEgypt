import { useMemo } from "react";
import { Link } from "react-router-dom";
import Container from "../ui/Container";
import SocialLinks from "./SocialLinks";
import { useLanguage } from "../../context/LanguageContext";
import { useCategories } from "../../hooks/useCategories";
import { buildNavItems } from "../../config/navigation";
import { CONTACT, MAPS_URL } from "../../config/siteConfig";

function navLabel(item, lang, t) {
  if (item.labelKey) return t(item.labelKey);
  return lang === "ar" ? item.label_ar : item.label_en;
}

export default function Footer() {
  const { t, lang, localizedPath } = useLanguage();
  const { categories } = useCategories();
  const navItems = useMemo(() => buildNavItems(categories), [categories]);
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface)]">
      <Container className="grid grid-cols-1 gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
        <div>
          <span className="text-2xl text-[var(--color-ink)]">{t("brand.name")}</span>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[var(--color-ink-muted)]">
            {t("brand.tagline")}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-medium text-[var(--color-ink)]">{t("footer.quickLinks")}</h3>
          <nav className="mt-4 flex flex-col gap-2.5">
            {navItems.map((item) => (
              <Link
                key={item.key}
                to={localizedPath(item.path)}
                className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
              >
                {navLabel(item, lang, t)}
              </Link>
            ))}
            <Link to={localizedPath("/track-order")} className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
              {t("footer.trackOrder")}
            </Link>
          </nav>
        </div>

        <div>
          <h3 className="text-sm font-medium text-[var(--color-ink)]">{t("footer.contact")}</h3>
          <ul className="mt-4 flex flex-col gap-2.5 text-sm text-[var(--color-ink-muted)]">
            <li>{CONTACT.phone || t("footer.comingSoon")}</li>
            <li>{CONTACT.email || t("footer.comingSoon")}</li>
            <li>
              {CONTACT.address ? (
                <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className="hover:text-[var(--color-ink)]">
                  {CONTACT.address}
                </a>
              ) : (
                t("footer.comingSoon")
              )}
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-medium text-[var(--color-ink)]">{t("footer.followUs")}</h3>
          <div className="mt-4">
            <SocialLinks />
          </div>
        </div>
      </Container>

      <div className="border-t border-[var(--color-border)]">
        <Container className="flex flex-col gap-2 py-6 text-xs text-[var(--color-ink-muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>{t("footer.rights").replace("{year}", year)}</span>
        </Container>
      </div>
    </footer>
  );
}
