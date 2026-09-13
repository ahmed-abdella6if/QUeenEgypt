import Hero from "../components/home/Hero";
import FeaturedCategories from "../components/home/FeaturedCategories";
import FeaturedProducts from "../components/home/FeaturedProducts";
import BrandEditorial from "../components/home/BrandEditorial";
import WhyChooseUs from "../components/home/WhyChooseUs";
import SocialSection from "../components/home/SocialSection";
import NewsletterCTA from "../components/home/NewsletterCTA";
import { useLanguage } from "../context/LanguageContext";
import { useHomeProducts } from "../hooks/useHomeProducts";
import { useSeo } from "../hooks/useSeo";
import { SOCIAL_LINKS } from "../config/siteConfig";

// SOCIAL_LINKS entries are "#" placeholders until real accounts exist (see
// siteConfig.js) — never emit a fake social URL as structured data.
const realSocialLinks = Object.values(SOCIAL_LINKS).filter((url) => url && url !== "#");

export default function HomePage() {
  const { t, localizedPath } = useLanguage();
  const { newProducts, bestSellers, loading, error } = useHomeProducts();

  useSeo({
    title: `${t("brand.name")} | ${t("hero.title")}`,
    description: t("hero.subtitle"),
    path: "/",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: t("brand.name"),
      url: window.location.origin,
      logo: `${window.location.origin}/logo.png`,
      ...(realSocialLinks.length ? { sameAs: realSocialLinks } : {}),
    },
  });

  return (
    <>
      <Hero />
      <FeaturedCategories />
      <FeaturedProducts
        title={t("products.newTitle")}
        subtitle={t("products.newSubtitle")}
        products={newProducts}
        loading={loading}
        error={error}
        emptyTitle={t("products.newEmptyTitle")}
        emptyBody={t("products.newEmptyBody")}
        viewAllHref={localizedPath("/shop")}
      />
      <BrandEditorial />
      <FeaturedProducts
        title={t("products.bestSellersTitle")}
        subtitle={t("products.bestSellersSubtitle")}
        products={bestSellers}
        loading={loading}
        error={error}
        emptyTitle={t("products.bestSellersEmptyTitle")}
        emptyBody={t("products.bestSellersEmptyBody")}
        viewAllHref={localizedPath("/shop")}
      />
      <WhyChooseUs />
      <SocialSection />
      <NewsletterCTA />
    </>
  );
}
