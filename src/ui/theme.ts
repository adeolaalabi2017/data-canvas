export const THEME_KEY = 'color-scheme';
export type Scheme = 'light dark' | 'light' | 'dark';

export const schemeFor = (stored: string | null): Scheme =>
  stored === 'light' || stored === 'dark' ? stored : 'light dark';
