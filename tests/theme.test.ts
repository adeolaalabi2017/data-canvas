import { describe, expect, it } from 'vitest';
import { schemeFor } from '../src/ui/theme';

describe('theme choice', () => {
  it('follows the system unless light or dark was stored', () => {
    expect(schemeFor(null)).toBe('light dark');
    expect(schemeFor('purple')).toBe('light dark');
    expect(schemeFor('dark')).toBe('dark');
    expect(schemeFor('light')).toBe('light');
  });
});
