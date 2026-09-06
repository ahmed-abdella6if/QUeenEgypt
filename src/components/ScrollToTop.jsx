import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/**
 * React Router doesn't reset scroll position on navigation the way a real
 * page load does — clicking a Navbar/footer link while scrolled down a
 * page left the new page open at that same scroll offset instead of its
 * top. Keyed on pathname only (not search params), so things like the Shop
 * page's price-filter/sort controls — which change the URL but not the
 * route — don't yank the scroll position around.
 */
export default function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
