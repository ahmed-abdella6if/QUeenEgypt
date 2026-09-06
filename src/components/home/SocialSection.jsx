import Container from "../ui/Container";
import SocialLinks from "../layout/SocialLinks";
import Reveal from "../ui/Reveal";
import { useLanguage } from "../../context/LanguageContext";

export default function SocialSection() {
  const { t } = useLanguage();

  return (
    <section className="py-16 sm:py-20">
      <Container className="flex flex-col items-center gap-5 text-center">
        <Reveal className="flex flex-col items-center gap-5">
          <h2 className="text-2xl text-[var(--color-ink)] sm:text-3xl">{t("social.title")}</h2>
          <p className="max-w-md text-[var(--color-ink-muted)]">{t("social.subtitle")}</p>
          <SocialLinks />
        </Reveal>
      </Container>
    </section>
  );
}
