import Container from "../components/ui/Container";
import SocialLinks from "../components/layout/SocialLinks";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { CONTACT, MAPS_URL } from "../config/siteConfig";

export default function ContactPage() {
  const { t } = useLanguage();

  useSeo({
    title: `${t("contactPage.title")} | ${t("brand.name")}`,
    description: t("contactPage.subtitle"),
    path: "/contact-us",
  });

  const rows = [
    { label: t("contactPage.phoneLabel"), value: CONTACT.phone },
    { label: t("contactPage.emailLabel"), value: CONTACT.email },
    { label: t("contactPage.addressLabel"), value: CONTACT.address },
  ];

  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-2xl">
        <h1 className="text-3xl text-[var(--color-ink)] sm:text-4xl">{t("contactPage.title")}</h1>
        <p className="mt-3 text-[var(--color-ink-muted)]">{t("contactPage.subtitle")}</p>

        <dl className="mt-10 divide-y divide-[var(--color-border)] rounded-[var(--radius-lg)] bg-[var(--color-surface)]">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between gap-4 px-5 py-4">
              <dt className="text-sm text-[var(--color-ink-muted)]">{row.label}</dt>
              <dd className="text-sm text-[var(--color-ink)]">{row.value || t("contactPage.comingSoon")}</dd>
            </div>
          ))}
        </dl>

        {CONTACT.address && (
          <a
            href={MAPS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block text-sm text-[var(--color-accent)] underline underline-offset-2"
          >
            {t("contactPage.viewOnMap")}
          </a>
        )}

        <div className="mt-10">
          <p className="mb-3 text-sm text-[var(--color-ink-muted)]">{t("footer.followUs")}</p>
          <SocialLinks />
        </div>
      </Container>
    </div>
  );
}
