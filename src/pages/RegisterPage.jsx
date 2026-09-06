import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import PasswordInput from "../components/auth/PasswordInput";
import Input from "../components/ui/Input";
import Button from "../components/ui/Button";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useSeo } from "../hooks/useSeo";
import { isValidEmail, PASSWORD_MIN_LENGTH } from "../utils/validation";

export default function RegisterPage() {
  const { t, localizedPath } = useLanguage();
  const { signUp, isAuthenticated, loading: authLoading } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState(null);
  const [success, setSuccess] = useState(false);

  useSeo({ title: `${t("auth.registerTitle")} | ${t("brand.name")}`, noindex: true });

  if (!authLoading && isAuthenticated) {
    return <Navigate to={localizedPath("/account")} replace />;
  }

  const validate = () => {
    const errors = {};
    if (!fullName.trim()) errors.fullName = t("auth.errors.required");
    if (!email.trim()) errors.email = t("auth.errors.required");
    else if (!isValidEmail(email)) errors.email = t("auth.errors.invalidEmail");
    if (!password) errors.password = t("auth.errors.required");
    else if (password.length < PASSWORD_MIN_LENGTH) errors.password = t("auth.errors.weakPassword");
    if (confirmPassword !== password) errors.confirmPassword = t("auth.errors.passwordMismatch");
    return errors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setErrorKey(null);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    const { error } = await signUp({ email: email.trim(), password, fullName: fullName.trim() });
    setSubmitting(false);

    if (error) {
      setErrorKey(error.i18nKey);
      return;
    }

    // Supabase may require email confirmation before a session exists —
    // show a clear success state rather than assuming an immediate login.
    setSuccess(true);
  };

  if (success) {
    return (
      <AuthLayout title={t("auth.registerSuccessTitle")} subtitle={t("auth.registerSuccessBody")}>
        <Button as={Link} to={localizedPath("/login")} size="lg" className="w-full justify-center">
          {t("auth.backToLogin")}
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t("auth.registerTitle")}
      subtitle={t("auth.registerSubtitle")}
      footer={
        <>
          {t("auth.haveAccount")}{" "}
          <Link to={localizedPath("/login")} className="text-[var(--color-ink)] underline underline-offset-2">
            {t("auth.loginLink")}
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          id="register-name"
          label={t("auth.fullName")}
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          error={fieldErrors.fullName}
          autoComplete="name"
          required
        />
        <Input
          id="register-email"
          type="email"
          label={t("auth.email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
          autoComplete="email"
          required
        />
        <PasswordInput
          id="register-password"
          label={t("auth.password")}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          autoComplete="new-password"
          required
        />
        <PasswordInput
          id="register-confirm-password"
          label={t("auth.confirmPassword")}
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          error={fieldErrors.confirmPassword}
          autoComplete="new-password"
          required
        />

        {errorKey && <p className="text-sm text-[var(--color-error)]">{t(errorKey)}</p>}

        <Button type="submit" size="lg" disabled={submitting} className="mt-2 justify-center">
          {submitting ? t("auth.creatingAccount") : t("auth.register")}
        </Button>
      </form>
    </AuthLayout>
  );
}