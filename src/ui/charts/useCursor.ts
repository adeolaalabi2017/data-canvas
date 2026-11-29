import { useState, type KeyboardEvent } from 'react';

/** Which mark is being read: set by pointing, or by arrow keys on the focused chart. */
export function useCursor(count: number) {
  const [active, setActive] = useState<number | null>(null);
  const clamp = (i: number) => Math.min(count - 1, Math.max(0, i));
  return {
    active: active === null || active >= count ? null : active,
    setActive,
    keys: {
      tabIndex: 0,
      onFocus: () => setActive((a) => a ?? 0),
      onBlur: () => setActive(null),
      onKeyDown(event: KeyboardEvent) {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (step === undefined && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        setActive((a) => (event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : clamp((a ?? 0) + step!)));
      },
    },
  };
}
