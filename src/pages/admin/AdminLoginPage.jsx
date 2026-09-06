import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../../components/auth/AuthLayout";
import PasswordInput from "../../components/auth/PasswordInput";
import Input from "../../components/ui/Input";
import Button from "../../components/ui/Button";
import AdminAccessDenied from "../../components/admin/AdminAccessDenied";
import { useAuth } from "../../context/AuthContext";
import { useIsAdmin } from "../../hooks/useIsAdmin";
import { useLanguage } from "../../context/LanguageContext";

/**
 * Reuses the exact same Supabase Auth sign-in as the customer LoginPage —
 * there is no separate admin authentication system. What's different is
 * what happens after: a successful sign-in still has to pass the real
 * is_admin() database check before reaching the portal.
 */
export default function AdminLoginPage() {
  const { t, localizedPath } = useLanguage();
  const { signIn, isAuthenticated, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get("redirect");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState(null);

  if (!authLoading && isAuthenticated) {
    if (adminLoading) return null;
    if (!isAdmin) return <AdminAccessDenied />;
    return <Navigate to={redirectParam ? decodeURIComponent(redirectParam) : localizedPath("/admin")} replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorKey(null);
    setSubmitting(true);

    const { error } = await signIn({ email: email.trim(), password });

    setSubmitting(false);
    if (error) {
      setErrorKey(error.i18nKey);
    }
    // On success, isAuthenticated flips true and the branch above decides
    // between the portal and AdminAccessDenied once the admin check resolves.
  };

  return (
    <AuthLayout
      title={t("admin.login.title")}
      subtitle={t("admin.login.subtitle")}
      footer={
        <Link to={localizedPath("/")} className="text-[var(--color-ink)] underline underline-offset-2">
          {t("admin.accessDenied.backToSite")}
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          id="admin-login-email"
          type="email"
          label={t("auth.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />
        <PasswordInput
          id="admin-login-password"
          label={t("auth.password")}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />

        {errorKey && <p className="text-sm text-[var(--color-error)]">{t(errorKey)}</p>}

        <Button type="submit" size="lg" disabled={submitting} className="mt-2 justify-center">
          {submitting ? t("auth.signingIn") : t("admin.login.submit")}
        </Button>
      </form>
    </AuthLayout>
  );
}
