import { describe, expect, it } from 'vitest';
import { exampleGraph } from '../src/store/graph';
import { countAt } from '../src/ui/count';

describe('count up', () => {
  it('starts at the old number, ends exactly on the new one and stays whole', () => {
    expect([countAt(100, 962, 0), countAt(100, 962, 1), countAt(100, 962, 2)]).toEqual([100, 962, 962]);
    expect(Number.isInteger(countAt(0, 7, 0.31))).toBe(true);
  });
  it('moves quickly first and settles (ease-out), in both directions', () => {
    expect(countAt(0, 1000, 0.5)).toBeGreaterThan(500);
    expect(countAt(1000, 0, 0.5)).toBeLessThan(500);
  });
});

describe('example layout', () => {
  it('leaves room between node cards', () => {
    const { nodes } = exampleGraph();
    const clashes = nodes.flatMap((a, i) =>
      nodes.slice(i + 1).filter((b) => Math.abs(a.position.x - b.position.x) < 196 && Math.abs(a.position.y - b.position.y) < 130).map((b) => `${a.id}/${b.id}`),
    );
    expect(clashes).toEqual([]);
  });
});
