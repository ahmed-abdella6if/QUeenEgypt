import { Link } from "react-router-dom";
import { ArrowRight, ArrowLeft, CookingPot } from "lucide-react";
import Container from "../ui/Container";
import SectionHeader from "../ui/SectionHeader";
import Reveal from "../ui/Reveal";
import DataState from "../ui/DataState";
import { useLanguage } from "../../context/LanguageContext";
import { useCategories } from "../../hooks/useCategories";
import { getCategoryDescription } from "../../data/categoryCopy";
import { getThumbnailUrl } from "../../utils/imageTransform";

export default function FeaturedCategories() {
  const { t, lang, isRtl, localizedPath } = useLanguage();
  const { categories, loading, error } = useCategories();
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeader title={t("categories.title")} subtitle={t("categories.subtitle")} />
        </Reveal>

        <div className="mt-10">
          <DataState
            loading={loading}
            error={error}
            isEmpty={categories.length === 0}
            loadingCount={3}
            emptyTitle={t("categories.emptyTitle")}
            emptyBody={t("categories.emptyBody")}
          >
            <div className="grid grid-cols-1 gap-8 sm:grid-cols-3">
              {categories.map((category, index) => (
                <Reveal key={category.slug} style={{ transitionDelay: `${index * 75}ms` }}>
                  <Link to={localizedPath(`/product/${category.slug}`)} className="group block">
                    <div className="relative aspect-square w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface-muted)]">
                      {category.image ? (
                        <img
                          src={getThumbnailUrl(category.image, 400)}
                          alt={lang === "ar" ? category.name_ar : category.name_en}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-standard)] group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center transition-transform duration-500 ease-[var(--ease-standard)] group-hover:scale-[1.04]">
                          <CookingPot className="h-12 w-12 text-[var(--color-border-strong)]" strokeWidth={1} />
                        </div>
                      )}

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <h3 className="pointer-events-none absolute inset-x-0 bottom-0 p-4 text-lg text-white">
                        {lang === "ar" ? category.name_ar : category.name_en}
                      </h3>
                    </div>
                    <div className="mt-4 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg text-[var(--color-ink)]">
                          {lang === "ar" ? category.name_ar : category.name_en}
                        </h3>
                        <p className="mt-1 max-w-xs text-sm text-[var(--color-ink-muted)]">
                          {getCategoryDescription(category.slug, lang)}
                        </p>
                      </div>
                      <ArrowIcon
                        className="mt-1 h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-transform duration-200 ease-[var(--ease-standard)] group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                        strokeWidth={1.5}
                      />
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
          </DataState>
        </div>
      </Container>
    </section>
  );
}
