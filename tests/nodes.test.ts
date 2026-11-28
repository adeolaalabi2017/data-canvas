import { describe, expect, it } from 'vitest';
import { registry } from '../src/nodes/registry';

const rel = (view: string, columns: string[]) => ({ view, columns });

describe('join', () => {
  const config = { type: 'inner' as const, leftKey: 'ID', rightKey: 'id' };
  it('suffixes right columns that clash ignoring case', () => {
    expect(registry.join.columns(config, [rel('l', ['ID', 'name']), rel('r', ['id', 'name'])])).toEqual(['ID', 'name', 'id_right', 'name_right']);
  });
  it('numbers a suffix that is already taken', () => {
    expect(registry.join.columns(config, [rel('l', ['ID', 'name', 'name_right']), rel('r', ['name'])])).toEqual(['ID', 'name', 'name_right', 'name_right2']);
  });
  it('requires a key on both sides', () => {
    expect(registry.join.validate({ type: 'inner', leftKey: 'ID', rightKey: '' }, [rel('l', ['ID']), rel('r', ['id'])])).toBe('Choose a key on both sides');
  });
});

describe('validation', () => {
  it('asks for a file', () => {
    expect(registry.source.validate(registry.source.defaults, [])).toBe('Choose a file');
  });
  it('names a configured column the input lacks', () => {
    expect(registry.dedupe.validate({ columns: ['x'] }, [rel('v', ['a'])])).toBe('Column "x" not found');
  });
  it('needs a date column', () => {
    expect(registry.dates.validate({ columns: [], order: 'dmy' }, [rel('v', ['a'])])).toBe('Choose at least one date column');
  });
});

describe('missing values', () => {
  it('quotes the fill value', () => {
    expect(registry.missing.toSQL({ columns: ['a'], mode: 'fill', fill: "O'Brien" }, [rel('v', ['a'])])).toContain("'O''Brien'");
  });
});
