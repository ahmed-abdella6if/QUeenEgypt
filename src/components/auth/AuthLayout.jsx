import { Link } from "react-router-dom";
import Container from "../ui/Container";
import { useLanguage } from "../../context/LanguageContext";

export default function AuthLayout({ title, subtitle, children, footer }) {
  const { t, localizedPath } = useLanguage();

  return (
    <div className="flex min-h-[70vh] items-center justify-center py-16 sm:py-24">
      <Container className="flex justify-center">
        <div className="w-full max-w-sm">
          <div className="text-center">
            <Link to={localizedPath("/")} className="text-2xl text-[var(--color-ink)]">
              {t("brand.name")}
            </Link>
            <h1 className="mt-7 text-2xl text-[var(--color-ink)]">{title}</h1>
            {subtitle && <p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">{subtitle}</p>}
          </div>

          <div className="mt-8">{children}</div>

          {footer && <div className="mt-6 text-center text-sm text-[var(--color-ink-muted)]">{footer}</div>}
        </div>
      </Container>
    </div>
  );
}