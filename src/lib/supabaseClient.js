import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Exported so the data layer (src/services/*) can short-circuit with a clear
// "not configured" error instead of letting supabase-js fail against an
// empty URL with a confusing network error.
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  // Stage 1 has no live Supabase project wired up yet — this warns loudly
  // in dev instead of failing silently once later stages start querying data.
  console.warn(
    "[supabase] VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set. " +
      "Copy .env.example to .env and fill in your project credentials."
  );
}

// supabase-js's createClient() *throws synchronously* on an empty/invalid
// URL — since this module is imported at the top of every service file,
// that throw would crash the entire app at load time whenever Supabase
// isn't configured, instead of the graceful per-query "not configured"
// state the data layer is built around. A syntactically valid placeholder
// URL keeps createClient() happy; isSupabaseConfigured (checked first in
// every service function) guarantees it's never actually used to make a
// request.
const placeholderUrl = "https://not-configured.supabase.co";
const placeholderKey = "not-configured";

export const supabase = createClient(supabaseUrl || placeholderUrl, supabaseAnonKey || placeholderKey);
