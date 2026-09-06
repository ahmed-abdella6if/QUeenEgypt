import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { checkIsAdmin } from "../services/adminService";

/**
 * Whether the signed-in user is an admin — backed entirely by the
 * is_admin() security-definer function (see the Stage 7 migration), never
 * a frontend flag. Waits for auth to resolve first; a signed-out visitor
 * is never even asked (isAdmin stays false, loading resolves immediately).
 */
export function useIsAdmin() {
  const { user, loading: authLoading } = useAuth();
  // Tracks which user id `isAdmin` was actually resolved for, so `loading`
  // can be computed during render (see below) instead of only from effect
  // state — effect state lags one render behind a `user` change (e.g. right
  // after AdminLoginPage's signIn() flips `user` from null to a value while
  // staying mounted), which without this would render one frame using the
  // *previous* user's stale isAdmin result (briefly showing Access Denied
  // instead of the portal). A fresh page load at /admin never hits this,
  // since the whole check already resolves before anything is rendered —
  // which is why "type /admin in the URL" worked but "log in, then redirect"
  // didn't.
  const [state, setState] = useState({ isAdmin: false, checkedForUserId: null });

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return undefined;

    if (!user) {
      setState({ isAdmin: false, checkedForUserId: null });
      return undefined;
    }

    checkIsAdmin().then(({ data }) => {
      if (cancelled) return;
      setState({ isAdmin: data, checkedForUserId: user.id });
    });

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  const loading = authLoading || (Boolean(user) && state.checkedForUserId !== user?.id);

  return { isAdmin: state.isAdmin, loading };
}
