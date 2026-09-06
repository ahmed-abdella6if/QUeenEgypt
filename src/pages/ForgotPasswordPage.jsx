import { useState } from "react";
import { Link } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { isValidEmail } from "../utils/validation";

export default function ForgotPasswordPage() {
  const { t, localizedPath } = useLanguage();
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState("");
  const [fieldError, setFieldError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState(null);
  const [sent, setSent] = useState(false);

  useSeo({ title: `${t("auth.forgotPasswordTitle")} | ${t("brand.name")}`, noindex: true });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorKey(null);

    if (!email.trim() || !isValidEmail(email)) {
      setFieldError(t("auth.errors.invalidEmail"));
      return;
    }
    setFieldError(null);
    setSubmitting(true);

    const redirectTo = `${window.location.origin}${localizedPath("/reset-password")}`;
    const { error } = await requestPasswordReset(email.trim(), redirectTo);

    setSubmitting(false);
    if (error) {
      setErrorKey(error.i18nKey);
      return;
    }
    setSent(true);
  };

  if (sent) {
    return (
      <AuthLayout title={t("auth.resetEmailSentTitle")} subtitle={t("auth.resetEmailSentBody")}>
        <Button as={Link} to={localizedPath("/login")} size="lg" className="w-full justify-center">
          {t("auth.backToLogin")}
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t("auth.forgotPasswordTitle")}
      subtitle={t("auth.forgotPasswordSubtitle")}
      footer={
        <Link to={localizedPath("/login")} className="text-[var(--color-ink)] underline underline-offset-2">
          {t("auth.backToLogin")}
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          id="forgot-email"
          type="email"
          label={t("auth.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError}
          autoComplete="email"
          required
        />

        {errorKey && <p className="text-sm text-[var(--color-error)]">{t(errorKey)}</p>}

        <Button type="submit" size="lg" disabled={submitting} className="mt-2 justify-center">
          {submitting ? t("auth.sendingResetLink") : t("auth.sendResetLink")}
        </Button>
      </form>
    </AuthLayout>
  );
}