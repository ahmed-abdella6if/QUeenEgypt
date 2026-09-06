import { useEffect, useRef, useState } from "react";

/**
 * Returns a ref to attach to a section and a boolean that flips to true
 * once the section enters the viewport, then stays true. Used for a single
 * quiet fade/slide-up per section — not per-card, per-line, or repeated.
 */
export function useInViewOnce(options = { threshold: 0.15 }) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || inView) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setInView(true);
        observer.disconnect();
      }
    }, options);

    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView]);

  return [ref, inView];
}
