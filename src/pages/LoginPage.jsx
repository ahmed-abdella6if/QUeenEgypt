import { useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import PasswordInput from "../components/auth/PasswordInput";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { useIsAdmin } from "../hooks/useIsAdmin";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";

export default function LoginPage() {
  const { t, localizedPath } = useLanguage();
  const { signIn, isAuthenticated, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const [searchParams] = useSearchParams();
  const redirectParam = searchParams.get("redirect");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState(null);

  useSeo({ title: `${t("auth.loginTitle")} | ${t("brand.name")}`, noindex: true });

  // Already signed in — no reason to show the form. An admin account with
  // no explicit redirect goes straight to the admin portal instead of the
  // customer account page; everyone else keeps the prior behavior. Waits
  // on the admin check so this doesn't briefly flash /account first.
  if (!authLoading && isAuthenticated) {
    if (!redirectParam && adminLoading) return null;
    const fallback = !redirectParam && isAdmin ? "/admin" : "/account";
    return <Navigate to={redirectParam ? decodeURIComponent(redirectParam) : localizedPath(fallback)} replace />;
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
    // On success, the isAuthenticated check above re-renders this
    // component into the <Navigate> branch on the next render.
  };

  return (
    <AuthLayout
      title={t("auth.loginTitle")}
      subtitle={t("auth.loginSubtitle")}
      footer={
        <>
          {t("auth.noAccount")}{" "}
          <Link to={localizedPath("/register")} className="text-[var(--color-ink)] underline underline-offset-2">
            {t("auth.registerLink")}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          id="login-email"
          type="email"
          label={t("auth.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />
        <PasswordInput
          id="login-password"
          label={t("auth.password")}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />

        <div className="flex justify-end">
          <Link to={localizedPath("/forgot-password")} className="text-sm text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]">
            {t("auth.forgotPassword")}
          </Link>
        </div>

        {errorKey && <p className="text-sm text-[var(--color-error)]">{t(errorKey)}</p>}

        <Button type="submit" size="lg" disabled={submitting} className="mt-2 justify-center">
          {submitting ? t("auth.signingIn") : t("auth.login")}
        </Button>
      </form>
    </AuthLayout>
  );
}