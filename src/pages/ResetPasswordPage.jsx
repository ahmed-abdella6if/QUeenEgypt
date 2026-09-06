import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import PasswordInput from "../components/auth/PasswordInput";
import Button from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { PASSWORD_MIN_LENGTH } from "../utils/validation";

export default function ResetPasswordPage() {
  const { t, localizedPath } = useLanguage();
  // Supabase's client parses the recovery link's token from the URL and
  // establishes a session automatically — session presence here is what
  // it means for the reset link to be valid.
  const { session, loading: authLoading, updatePassword } = useAuth();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState(null);
  const [confirmError, setConfirmError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState(null);
  const [success, setSuccess] = useState(false);

  useSeo({ title: `${t("auth.resetPasswordTitle")} | ${t("brand.name")}`, noindex: true });

  if (success) {
    return <Navigate to={localizedPath("/account")} replace />;
  }

  if (!authLoading && !session) {
    return (
      <AuthLayout title={t("auth.resetLinkInvalidTitle")} subtitle={t("auth.resetLinkInvalidBody")}>
        <Button as={Link} to={localizedPath("/forgot-password")} size="lg" className="w-full justify-center">
          {t("auth.sendResetLink")}
        </Button>
      </AuthLayout>
    );
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorKey(null);
    setPasswordError(null);
    setConfirmError(null);

    let hasError = false;
    if (password.length < PASSWORD_MIN_LENGTH) {
      setPasswordError(t("auth.errors.weakPassword"));
      hasError = true;
    }
    if (confirmPassword !== password) {
      setConfirmError(t("auth.errors.passwordMismatch"));
      hasError = true;
    }
    if (hasError) return;

    setSubmitting(true);
    const { error } = await updatePassword(password);
    setSubmitting(false);

    if (error) {
      setErrorKey(error.i18nKey);
      return;
    }
    setSuccess(true);
  };

  return (
    <AuthLayout title={t("auth.resetPasswordTitle")} subtitle={t("auth.resetPasswordSubtitle")}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <PasswordInput
          id="reset-password"
          label={t("auth.newPassword")}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={passwordError}
          autoComplete="new-password"
          required
        />
        <PasswordInput
          id="reset-confirm-password"
          label={t("auth.confirmPassword")}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={confirmError}
          autoComplete="new-password"
          required
        />

        {errorKey && <p className="text-sm text-[var(--color-error)]">{t(errorKey)}</p>}

        <Button type="submit" size="lg" disabled={submitting} className="mt-2 justify-center">
          {submitting ? t("auth.updatingPassword") : t("auth.updatePassword")}
        </Button>
      </form>
    </AuthLayout>
  );
}