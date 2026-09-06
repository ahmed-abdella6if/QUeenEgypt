import { Link } from "react-router-dom";
import Container from "../components/ui/Container";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";

/** Catch-all for any unmatched path under /:lang — see App.jsx's path="*" child route. */
export default function NotFoundPage() {
  const { t, localizedPath } = useLanguage();

  useSeo({ title: t("notFoundPage.title"), noindex: true });

  return (
    <Container className="py-20">
      <EmptyState
        title={t("notFoundPage.title")}
        body={t("notFoundPage.body")}
        action={
          <Button as={Link} to={localizedPath("/")} variant="outline">
            {t("notFoundPage.backHome")}
          </Button>
        }
      />
    </Container>
  );
}
