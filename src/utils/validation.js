const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return EMAIL_PATTERN.test(value.trim());
}

// A client-side floor for a good password — Supabase's own project-level
// minimum is still enforced server-side and may differ; this just avoids
// a pointless round trip for an obviously-too-short password.
export const PASSWORD_MIN_LENGTH = 8;