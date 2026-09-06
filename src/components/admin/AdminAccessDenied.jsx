import { Link } from "react-router-dom";
import Container from "../ui/Container";
import Button from "../ui/Button";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Shown whenever an authenticated visitor is not an admin — used both by
 * AdminProtectedRoute (already inside the portal) and AdminLoginPage
 * (right after a successful sign-in that turns out not to be an admin).
 * The customer session is left intact; this only blocks admin access.
 */
export default function AdminAccessDenied() {
  const { t, localizedPath } = useLanguage();
  const { signOut } = useAuth();

  const handleSignOut = async () => {
    await signOut();
  };

  return (
    <Container className="flex min-h-[70vh] items-center justify-center py-20">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl text-[var(--color-ink)]">{t("admin.accessDenied.title")}</h1>
        <p className="mt-3 text-[var(--color-ink-muted)]">{t("admin.accessDenied.body")}</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Button onClick={handleSignOut} variant="outline">
            {t("admin.accessDenied.signOut")}
          </Button>
          <Button as={Link} to={localizedPath("/")} variant="ghost">
            {t("admin.accessDenied.backToSite")}
          </Button>
        </div>
      </div>
    </Container>
  );
}
