import Container from "../components/ui/Container";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";

export default function AboutPage() {
  const { t } = useLanguage();

  useSeo({
    title: `${t("aboutPage.title")} | ${t("brand.name")}`,
    description: t("aboutPage.subtitle"),
    path: "/about-us",
  });

  const sections = [
    { title: t("aboutPage.whoWeAreTitle"), body: t("aboutPage.whoWeAreBody") },
    { title: t("aboutPage.qualityTitle"), body: t("aboutPage.qualityBody") },
    { title: t("aboutPage.offeringsTitle"), body: t("aboutPage.offeringsBody") },
  ];

  return (
    <div className="py-14 sm:py-20">
      <Container className="max-w-3xl">
        {/* Page title/subtitle are intentionally not shown — kept for SEO
            (useSeo above) and screen readers only; the visible page now
            starts directly at "Who We Are". */}
        <h1 className="sr-only">{t("aboutPage.title")}</h1>

        <div className="flex flex-col gap-10">
          {sections.map((section) => (
            <div key={section.title}>
              <h2 className="text-lg text-[var(--color-ink)]">{section.title}</h2>
              <p className="mt-3 leading-relaxed text-[var(--color-ink-muted)]">{section.body}</p>
            </div>
          ))}
        </div>
      </Container>
    </div>
  );
}
