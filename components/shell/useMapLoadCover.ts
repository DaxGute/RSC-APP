/**
 * Holds the painted map snapshot until the load splash is fully opaque,
 * then publishes the settled snapshot and only then lets the splash fade out.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

type CoverPhase = 'idle' | 'covering' | 'opaque' | 'armed';

type UseMapLoadCoverArgs<T> = {
  /** True on the map tab, where the splash is shown. */
  coverOnThisTab: boolean;
  /** True while a fetch is in flight or the next snapshot is not ready to paint. */
  busy: boolean;
  /** Latest hook snapshot. Identity should change only when the data changes. */
  live: T;
};

export function useMapLoadCover<T>({ coverOnThisTab, busy, live }: UseMapLoadCoverArgs<T>) {
  const liveRef = useRef(live);
  liveRef.current = live;
  const [presented, setPresented] = useState(live);
  const [phase, setPhase] = useState<CoverPhase>(busy ? 'covering' : 'idle');
  /** True after the splash has been painted opaque for this appearance. */
  const [splashShown, setSplashShown] = useState(false);

  // Same render as the load start, so the splash is opaque before paint instead of a frame later.
  if (busy && coverOnThisTab && phase === 'idle') {
    setPhase('covering');
  } else if (busy && coverOnThisTab && phase === 'armed') {
    setPhase('opaque');
  }

  const splashVisible = coverOnThisTab && phase !== 'idle';

  useEffect(() => {
    if (!splashVisible) setSplashShown(false);
  }, [splashVisible]);

  const onSplashFullyShown = useCallback(() => {
    setSplashShown(true);
    setPhase((current) => (current === 'covering' ? 'opaque' : current));
  }, []);

  useEffect(() => {
    if (busy && coverOnThisTab) return;
    // Off the map tab there is nothing to cover; take the latest snapshot immediately.
    if (!busy && !coverOnThisTab && phase !== 'idle') {
      setPresented(liveRef.current);
      setPhase('idle');
      return;
    }
    // Splash is fully up and the next snapshot is ready: paint it before fading.
    if (!busy && splashShown && coverOnThisTab && (phase === 'opaque' || phase === 'covering')) {
      setPresented(liveRef.current);
      setPhase('armed');
      return;
    }
    if (!busy && phase === 'idle') {
      setPresented(liveRef.current);
    }
  }, [busy, coverOnThisTab, live, phase, splashShown]);

  // Fade only after the presented snapshot has painted, plus one frame for native map layers.
  useEffect(() => {
    if (phase !== 'armed') return;
    if (busy) {
      setPhase('opaque');
      return;
    }
    if (!coverOnThisTab) {
      setPhase('idle');
      return;
    }
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
        setPhase((current) => (current === 'armed' ? 'idle' : current));
      });
    });
    return () => {
      cancelAnimationFrame(outer);
      if (inner) cancelAnimationFrame(inner);
    };
  }, [busy, coverOnThisTab, phase]);

  return {
    presented,
    splashVisible,
    loadCoverOpaque: splashShown && (phase === 'opaque' || phase === 'armed'),
    onSplashFullyShown,
  };
}
