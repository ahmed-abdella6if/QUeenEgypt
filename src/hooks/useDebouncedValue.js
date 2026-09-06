import { useEffect, useState } from "react";

/** Returns `value`, but updated only after it stops changing for `delayMs` —
 * used for admin search inputs so typing doesn't fire a request per
 * keystroke. */
export function useDebouncedValue(value, delayMs = 400) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
