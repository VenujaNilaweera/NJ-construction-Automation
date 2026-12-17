'use client';
import { useEffect, useRef, useState } from 'react';

/** A number that glides to its new value instead of jumping. Follows the OS "reduce motion" setting. */
export function useSmooth(target: number | null, ms = 1200) {
  const [shown, setShown] = useState(target);
  const now = useRef(target);  // what is on screen, so a new value starts from there, also halfway through
  useEffect(() => {
    const from = now.current;
    if (target === null || from === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      now.current = target; setShown(target); return;
    }
    let frame = 0; const started = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - started) / ms);
      now.current = from + (target - from) * (1 - Math.pow(1 - p, 3)); // fast at first, then settles
      setShown(now.current);
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return shown;
}
