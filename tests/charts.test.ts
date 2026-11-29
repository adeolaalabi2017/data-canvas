import { describe, expect, it } from 'vitest';
import { formatTick, formatValue } from '../src/ui/charts/format';
import { niceDomain, scale } from '../src/ui/charts/scale';

describe('axis domain', () => {
  it.each([
    [[5, 9], 0, 10], [[-3, 4], -4, 4], [[0, 0], 0, 1], [[], 0, 1], [[-8, -2], -8, 0], [[41110.59, 32205.89], 0, 50000],
  ] as [number[], number, number][])('covers %j from zero with round ends', (values, min, max) => {
    const domain = niceDomain(values);
    expect([domain.min, domain.max]).toEqual([min, max]);
    expect(domain.ticks).toContain(0);
    expect([domain.ticks[0], domain.ticks.at(-1)]).toEqual([min, max]);
    expect(domain.ticks.length).toBeLessThanOrEqual(6);
  });
  it('keeps fractional ticks exact', () => {
    expect(niceDomain([0.3]).ticks).toEqual([0, 0.1, 0.2, 0.3]);
  });
  it('maps the domain onto a length', () => {
    const place = scale({ min: -4, max: 4 }, 200);
    expect([place(-4), place(0), place(4)]).toEqual([0, 100, 200]);
  });
});

describe('number formatting', () => {
  it('keeps every digit of a large amount', () => {
    expect(formatValue('12345678901234.56', { prefix: '', decimals: 2 })).toBe('12,345,678,901,234.56');
  });
  it('puts the sign before the prefix and pads decimals', () => {
    expect(formatValue('-5', { prefix: '$', decimals: 2 })).toBe('-$5.00');
    expect(formatValue('1234.567', { prefix: '€', decimals: 0 })).toBe('€1,235');
  });
  it('shows a dash for no value', () => {
    expect(formatValue(null, { prefix: '$', decimals: 0 })).toBe('–');
  });
  it('shortens axis labels', () => {
    expect([formatTick(50000), formatTick(0), formatTick(-1500000), formatTick(0.1)]).toEqual(['50K', '0', '-1.5M', '0.1']);
  });
});
