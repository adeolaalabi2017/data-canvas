import { useEffect, useState } from 'react';
import { schemeFor, THEME_KEY, type Scheme } from './theme';

const meta = () => document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!;

export function ThemeSelect() {
  const [scheme, setScheme] = useState<Scheme>(() => schemeFor(meta().content));

  useEffect(() => {
    if (meta().content === scheme) return;
    // Without this every colour transition fires at once and the switch smears.
    const root = document.documentElement;
    root.classList.add('theme-switching');
    meta().content = scheme;
    void root.offsetHeight;
    const frame = requestAnimationFrame(() => root.classList.remove('theme-switching'));
    return () => {
      cancelAnimationFrame(frame);
      root.classList.remove('theme-switching');
    };
  }, [scheme]);

  useEffect(() => {
    const sync = (e: StorageEvent) => e.key === THEME_KEY && setScheme(schemeFor(e.newValue));
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function choose(next: Scheme) {
    setScheme(next);
    try {
      if (next === 'light dark') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage blocked: the choice lasts until reload.
    }
  }

  return (
    <label className="theme">
      <span>Theme</span>
      <select value={scheme} onChange={(e) => choose(schemeFor(e.target.value))}>
        <option value="light dark">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
