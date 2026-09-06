import { Gem, ShieldCheck, Flame, UtensilsCrossed } from "lucide-react";
import Container from "../ui/Container";
import SectionHeader from "../ui/SectionHeader";
import Reveal from "../ui/Reveal";
import { useLanguage } from "../../context/LanguageContext";

const ICONS = [Gem, ShieldCheck, Flame, UtensilsCrossed];

export default function WhyChooseUs() {
  const { t } = useLanguage();
  const items = t("benefits.items");

  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeader title={t("benefits.title")} />
        </Reveal>

        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {Array.isArray(items) &&
            items.map((item, index) => {
              const Icon = ICONS[index % ICONS.length];
              return (
                <Reveal key={item.title} style={{ transitionDelay: `${index * 75}ms` }}>
                  <Icon className="h-6 w-6 text-[var(--color-primary)]" strokeWidth={1.5} />
                  <h3 className="mt-4 text-base text-[var(--color-ink)]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ink-muted)]">{item.body}</p>
                </Reveal>
              );
            })}
        </div>
      </Container>
    </section>
  );
}
