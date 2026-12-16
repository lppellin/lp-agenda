import { useEffect, useState } from 'react';

export type PresenceState = 'entering' | 'entered' | 'exiting';

/**
 * Keeps an element mounted through its CSS exit transition and triggers a
 * double-rAF transition from 'entering' to 'entered' so CSS transitions play
 * cleanly on mount and reverse smoothly if interrupted mid-flight.
 */
export function usePresence(open: boolean, exitDurationMs = 150): {
  mounted: boolean;
  state: PresenceState;
} {
  const [exiting, setExiting] = useState(open);
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (open) {
      setExiting(true);
      setEntered(false);
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setEntered(true);
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    setEntered(false);
    if (!exiting) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? 0 : exitDurationMs;
    const timer = window.setTimeout(() => {
      setExiting(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [open, exitDurationMs, exiting]);

  const mounted = open || exiting;
  const state: PresenceState = !open ? 'exiting' : entered ? 'entered' : 'entering';
  return { mounted, state };
}
