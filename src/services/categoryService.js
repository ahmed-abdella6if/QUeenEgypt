import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";

// Every service function returns { data, error }. `error` is either null or
// { code, message } where `code` is one of:
//   "not_configured" — Supabase env vars are missing
//   "fetch_failed"    — the query reached Supabase but failed
// UI components map `code` to a translated message via i18n; they never
// need to know Supabase's own error shape.

function notConfiguredError() {
  return {
    data: null,
    error: { code: "not_configured", message: "Supabase is not configured." },
  };
}

function fetchFailedError(err) {
  return {
    data: null,
    error: { code: "fetch_failed", message: err?.message ?? "Request failed." },
  };
}

/**
 * All active categories, in a stable order for nav/homepage display.
 * @returns {Promise<{data: Array|null, error: object|null}>}
 */
export async function getActiveCategories() {
  if (!isSupabaseConfigured) return notConfiguredError();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name_en, name_ar, slug, image, is_active, sort_order, created_at")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });

  if (error) return fetchFailedError(error);
  return { data, error: null };
}

/**
 * A single active category by slug — used by the category landing page.
 * Never look up by ID from the frontend; the slug is the public identifier.
 * @param {string} slug
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
export async function getCategoryBySlug(slug) {
  if (!isSupabaseConfigured) return notConfiguredError();
  if (!slug) return { data: null, error: null };

  const { data, error } = await supabase
    .from("categories")
    .select("id, name_en, name_ar, slug, image, is_active, created_at")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();

  if (error) return fetchFailedError(error);
  return { data, error: null };
}
