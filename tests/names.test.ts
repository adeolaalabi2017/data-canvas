import { describe, expect, it } from 'vitest';
import { uniqueName } from '../src/nodes/names';

describe('unique names', () => {
  it('differs by more than case and records what it handed out', () => {
    const taken = new Set(['rows']);
    expect([uniqueName('Rows', taken), uniqueName('rows', taken), uniqueName('x', taken, '_right')]).toEqual(['Rows_2', 'rows_3', 'x']);
    expect(uniqueName('X', taken, '_right')).toBe('X_right');
  });
});
