// Maps a Supabase Auth (GoTrue) error onto one of the translated
// "auth.errors.*" keys in src/i18n/*.json. Supabase-js v2 errors carry a
// structured `.code` (e.g. "invalid_credentials") — that's checked first;
// older/edge-case errors without one fall back to matching `.message`.
// Always returns { code, i18nKey } so callers can do t(error.i18nKey).

const CODE_TO_KEY = {
  invalid_credentials: "invalidCredentials",
  user_already_exists: "emailInUse",
  email_exists: "emailInUse",
  user_already_registered: "emailInUse",
  email_not_confirmed: "emailNotConfirmed",
  weak_password: "weakPassword",
  over_email_send_rate_limit: "rateLimited",
  over_request_rate_limit: "rateLimited",
  session_not_found: "sessionExpired",
  session_expired: "sessionExpired",
  refresh_token_not_found: "sessionExpired",
  refresh_token_already_used: "sessionExpired",
};

function isNetworkError(error) {
  const message = (error?.message ?? "").toLowerCase();
  return error?.status === 0 || message.includes("network") || message.includes("failed to fetch");
}

function keyFromMessage(message) {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) return "invalidCredentials";
  if (lower.includes("already registered") || lower.includes("already exists")) return "emailInUse";
  if (lower.includes("email not confirmed") || lower.includes("email logins are disabled")) return "emailNotConfirmed";
  if (lower.includes("password")) return "weakPassword";
  if (lower.includes("rate limit")) return "rateLimited";
  if (lower.includes("session") || lower.includes("jwt") || lower.includes("token")) return "sessionExpired";
  return null;
}

export function mapAuthError(error) {
  if (!error) return null;

  if (isNetworkError(error)) {
    return { code: "network", i18nKey: "auth.errors.network" };
  }

  const mappedKey = CODE_TO_KEY[error.code] ?? keyFromMessage(error.message ?? "");

  if (mappedKey) {
    return { code: error.code ?? mappedKey, i18nKey: `auth.errors.${mappedKey}` };
  }

  return { code: "generic", i18nKey: "auth.errors.generic" };
}
