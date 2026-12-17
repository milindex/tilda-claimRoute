'use client';

import { useEffect, useState } from 'react';

/**
 * Subscribes to a CSS media query. Starts from `defaultValue` so SSR and the first
 * client render agree; pass `true` when the desktop layout should be the default.
 */
export function useMediaQuery(query: string, defaultValue = false): boolean {
  const [matches, setMatches] = useState(defaultValue);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(query);
    const update = () => {
      setMatches(mediaQuery.matches);
    };

    update();
    mediaQuery.addEventListener('change', update);
    return () => {
      mediaQuery.removeEventListener('change', update);
    };
  }, [query]);

  return matches;
}
