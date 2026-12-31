import { useEffect, useRef, useState } from 'react';
import { reducedMotion } from '../lib/fx';

// Eases to `target`: from 0 the first time, then from what is on the screen.
export function useCountUp(target: number, duration = 1400, delay = 0): number {
  const [v, setV] = useState(reducedMotion() ? target : 0);
  const shown = useRef(0);
  shown.current = v;
  useEffect(() => {
    if (reducedMotion()) {
      setV(target);
      return;
    }
    let raf = 0;
    const from = shown.current;
    const t0 = performance.now() + delay;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / duration));
      setV(from + (target - from) * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, delay]);
  return v;
}
