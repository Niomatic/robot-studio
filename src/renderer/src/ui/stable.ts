import { useCallback, useInsertionEffect, useRef } from 'react';

/**
 * A handler whose identity never changes and that always calls the newest version (brief 154): passed to a memoized
 * drawing, it lets the drawing skip a render when only the pointer moved.
 */
export function useStable<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  useInsertionEffect(() => { latest.current = fn; });
  return useCallback((...args: A) => latest.current(...args), []);
}

/** One empty set and list for "nothing", so that "nothing" does not look like a change to a memoized component. */
export const NOTHING_CHANGED: ReadonlySet<string> = new Set<string>();
export const NO_FINDINGS: never[] = []; // never written to
