import Container from "../ui/Container";
import Reveal from "../ui/Reveal";
import { useLanguage } from "../../context/LanguageContext";

export default function BrandEditorial() {
  const { t, lang } = useLanguage();
  const image = lang === "ar" ? "/brand-editorial-ar.jpeg" : "/brand-editorial-en.jpg";

  return (
    <section className="bg-[var(--color-surface)] py-16 sm:py-24">
      <Container className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2">
        <Reveal className="w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)] order-2 lg:order-1">
          <img src={image} alt={t("editorial.title")} className="h-auto w-full" />
        </Reveal>

        <Reveal className="order-1 max-w-lg lg:order-2">
          <p className="text-sm tracking-wide text-[var(--color-accent)]">{t("editorial.eyebrow")}</p>
          <h2 className="mt-4 text-3xl leading-tight text-[var(--color-ink)] sm:text-4xl">
            {t("editorial.title")}
          </h2>
          <p className="mt-5 leading-relaxed text-[var(--color-ink-muted)]">{t("editorial.body")}</p>
        </Reveal>
      </Container>
    </section>
  );
}
