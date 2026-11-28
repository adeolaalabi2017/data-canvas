import { useEffect, useState } from 'react';

/** Stays true for a moment after `active` ends, so very short work is still visible. */
export function useLinger(active: boolean, ms: number): boolean {
  const [on, setOn] = useState(active);
  useEffect(() => {
    if (active) return setOn(true);
    const timer = setTimeout(() => setOn(false), ms);
    return () => clearTimeout(timer);
  }, [active, ms]);
  return on;
}
