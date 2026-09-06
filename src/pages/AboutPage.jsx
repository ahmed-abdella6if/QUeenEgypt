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

        {/* One bigger logo runs beside the whole stack of sections (not
            just the first) on wider screens — the text column is kept
            narrow (not stretched to fill the row) so it wraps onto more
            lines. Text is first in markup and plain `flex-row` (not
            `-reverse`) is direction-aware on its own: that puts text at
            the row's start — left in English, right in Arabic — with the
            logo right after it, both packed together with one `gap`
            between them, not spread apart with empty space on one side
            (which `-reverse`'s own default packing caused here before).
            Stacks on narrow screens, where a row this wide would cramp
            everything. */}
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:gap-10">
          <div className="flex flex-col gap-10 sm:max-w-sm">
            {sections.map((section) => (
              <div key={section.title}>
                <h2 className="text-lg text-[var(--color-ink)]">{section.title}</h2>
                <p className="mt-3 leading-relaxed text-[var(--color-ink-muted)]">{section.body}</p>
              </div>
            ))}
          </div>

          <div className="w-full max-w-[220px] shrink-0 overflow-hidden rounded-[var(--radius-lg)] sm:w-56">
            <img src="/mbg-logo.jpeg" alt="Moustafa El Banna Group (MBG)" className="w-full object-contain" />
          </div>
        </div>
      </Container>
    </div>
  );
}
