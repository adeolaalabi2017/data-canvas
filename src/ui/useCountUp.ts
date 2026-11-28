import { useEffect, useRef, useState } from 'react';
import { countAt } from './count';

const DURATION = 600;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts from the last number shown to the new one. Null (no result yet) passes through. */
export function useCountUp(target: number | null): number | null {
  const [shown, setShown] = useState(0);
  const last = useRef(0);

  useEffect(() => {
    if (target === null) return;
    const from = last.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = still() ? 1 : (now - start) / DURATION;
      last.current = countAt(from, target, t);
      setShown(last.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return target === null ? null : shown;
}
