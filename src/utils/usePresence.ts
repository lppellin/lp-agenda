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
  const [mounted, setMounted] = useState(open);
  const [state, setState] = useState<PresenceState>(open ? 'entering' : 'exiting');

  useEffect(() => {
    if (open) {
      setMounted(true);
      setState('entering');
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          setState('entered');
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        cancelAnimationFrame(raf2);
      };
    }

    if (!mounted) return;
    setState('exiting');
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? 0 : exitDurationMs;
    const timer = window.setTimeout(() => {
      setMounted(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [open, exitDurationMs, mounted]);

  return { mounted, state };
}
