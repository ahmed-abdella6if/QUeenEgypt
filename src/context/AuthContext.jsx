import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";
import { mapAuthError } from "../utils/authErrors";

const AuthContext = createContext(null);

function notConfiguredError() {
  return { code: "not_configured", i18nKey: "auth.errors.notConfigured" };
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  // Starts true only when Supabase is actually configured — otherwise
  // there is nothing to wait for, so the app never blocks on it.
  const [loading, setLoading] = useState(isSupabaseConfigured);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;

    let cancelled = false;

    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      setSession(data.session ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (cancelled) return;
      setSession(nextSession);
      setLoading(false);
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(() => {
    const user = session?.user ?? null;

    return {
      user,
      session,
      loading,
      isAuthenticated: Boolean(user),

      async signUp({ email, password, fullName }) {
        if (!isSupabaseConfigured) return { data: null, error: notConfiguredError() };
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          // The customer's name lives in Supabase Auth user metadata, not a
          // separate table — there's no customer profile table yet.
          options: { data: { full_name: fullName } },
        });
        return { data, error: error ? mapAuthError(error) : null };
      },

      async signIn({ email, password }) {
        if (!isSupabaseConfigured) return { data: null, error: notConfiguredError() };
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        return { data, error: error ? mapAuthError(error) : null };
      },

      async signOut() {
        if (!isSupabaseConfigured) return { error: null };
        const { error } = await supabase.auth.signOut();
        return { error: error ? mapAuthError(error) : null };
      },

      async requestPasswordReset(email, redirectTo) {
        if (!isSupabaseConfigured) return { error: notConfiguredError() };
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
        return { error: error ? mapAuthError(error) : null };
      },

      async updatePassword(newPassword) {
        if (!isSupabaseConfigured) return { error: notConfiguredError() };
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        return { error: error ? mapAuthError(error) : null };
      },
    };
  }, [session, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}