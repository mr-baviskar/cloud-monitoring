"use client";

import { useEffect, useState } from "react";

/** Subscribe to a CSS media query from React. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia(query);
    setMatches(mql.matches);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

/** True on small (mobile) viewports. Breakpoint matches Tailwind's `md`. */
export function useIsMobile(): boolean {
  return useMediaQuery("(max-width: 767px)");
}
