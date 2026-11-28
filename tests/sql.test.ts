import { describe, expect, it } from 'vitest';
import { ident, lit } from '../src/engine/sql';

describe('quoting', () => {
  it('doubles embedded quotes in identifiers', () => {
    expect(ident('a"b')).toBe('"a""b"');
  });
  it('doubles embedded quotes in literals', () => {
    expect(lit("it's")).toBe("'it''s'");
  });
});
