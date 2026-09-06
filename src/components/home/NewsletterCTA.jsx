import { Link } from "react-router-dom";
import Container from "../ui/Container";
import Button from "../ui/Button";
import Reveal from "../ui/Reveal";
import { useLanguage } from "../../context/LanguageContext";

export default function NewsletterCTA() {
  const { t, localizedPath } = useLanguage();

  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal className="rounded-[var(--radius-lg)] bg-[var(--color-ink)] px-6 py-14 text-center sm:px-12 sm:py-20">
          <h2 className="mx-auto max-w-xl text-3xl leading-tight text-[var(--color-bg)] sm:text-4xl">
            {t("newsletter.title")}
          </h2>
          <p className="mx-auto mt-4 max-w-md text-[var(--color-bg)]/70">{t("newsletter.subtitle")}</p>
          <div className="mt-8">
            <Button as={Link} to={localizedPath("/shop")} variant="accent" size="lg">
              {t("newsletter.cta")}
            </Button>
          </div>
        </Reveal>
      </Container>
    </section>
  );
}
