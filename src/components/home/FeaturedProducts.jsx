import { Link } from "react-router-dom";
import Container from "../ui/Container";
import SectionHeader from "../ui/SectionHeader";
import Button from "../ui/Button";
import Reveal from "../ui/Reveal";
import DataState from "../ui/DataState";
import ProductCard from "../product/ProductCard";
import { useLanguage } from "../../context/LanguageContext";
import { useAddToCartHandler } from "../../hooks/useAddToCartHandler";
import { getProductPath } from "../../utils/productLinks";

export default function FeaturedProducts({
  title,
  subtitle,
  products,
  loading,
  error,
  emptyTitle,
  emptyBody,
  viewAllHref,
}) {
  const { t, lang, localizedPath } = useLanguage();
  const handleAddToCart = useAddToCartHandler();

  return (
    <section className="py-16 sm:py-24">
      <Container>
        <Reveal>
          <SectionHeader
            title={title}
            subtitle={subtitle}
            action={
              viewAllHref && (
                <Button as={Link} to={viewAllHref} variant="outline" size="sm">
                  {t("products.viewAll")}
                </Button>
              )
            }
          />
        </Reveal>

        <div className="mt-10">
          <DataState loading={loading} error={error} isEmpty={products.length === 0} emptyTitle={emptyTitle} emptyBody={emptyBody}>
            <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
              {products.map((product, index) => (
                <Reveal key={product.id} style={{ transitionDelay: `${(index % 4) * 60}ms` }}>
                  <ProductCard
                    id={product.id}
                    href={localizedPath(getProductPath(product))}
                    image={product.image}
                    name={lang === "ar" ? product.name_ar : product.name_en}
                    price={product.price}
                    salePrice={product.salePrice}
                    isNew={product.isNew}
                    outOfStock={product.outOfStock}
                    onAddToCart={() => handleAddToCart(product)}
                  />
                </Reveal>
              ))}
            </div>
          </DataState>
        </div>
      </Container>
    </section>
  );
}
