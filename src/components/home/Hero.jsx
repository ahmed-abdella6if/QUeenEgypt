import { Link } from "react-router-dom";
import { ArrowRight, ArrowLeft } from "lucide-react";
import Container from "../ui/Container";
import Button from "../ui/Button";
import { useLanguage } from "../../context/LanguageContext";

export default function Hero() {
  const { t, lang, isRtl, localizedPath } = useLanguage();
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;
  const image = lang === "ar" ? "/hero-ar.jpeg" : "/hero-en.jpg";

  return (
    <section className="relative overflow-hidden">
      <Container className="grid grid-cols-1 items-center gap-12 py-16 sm:py-20 lg:grid-cols-2 lg:py-28">
        <div className="max-w-xl">
          <p className="text-sm tracking-wide text-[var(--color-accent)]">{t("hero.eyebrow")}</p>
          <h1 className="mt-4 text-5xl leading-[1.05] text-[var(--color-ink)] sm:text-6xl">
            {t("hero.title")}
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed text-[var(--color-ink-muted)]">
            {t("hero.subtitle")}
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Button as={Link} to={localizedPath("/shop")} size="lg">
              {t("hero.ctaPrimary")}
              <ArrowIcon className="h-4 w-4" strokeWidth={1.75} />
            </Button>
            <Button as={Link} to={localizedPath("/product/new-granite")} variant="ghost" size="lg">
              {t("hero.ctaSecondary")}
            </Button>
          </div>
        </div>

        <div className="w-full max-w-lg justify-self-center overflow-hidden rounded-[var(--radius-lg)] lg:justify-self-end">
          <img
            src={image}
            alt={t("hero.title")}
            className="h-auto w-full"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        </div>
      </Container>
    </section>
  );
}
