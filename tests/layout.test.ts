import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { compile } from '../src/engine/compile';
import { tileData, type TileData } from '../src/engine/tiles';
import { exampleGraph, restore, useGraph } from '../src/store/graph';
import { moveTile, orderedTiles, toggleWide } from '../src/store/layout';
import { useRuntime } from '../src/store/runtime';
import type { Configs } from '../src/nodes/types';
import { graph, node } from './helpers';
import { createNodeExecutor } from './nodeExecutor';

const sample = (name: string) => new Uint8Array(readFileSync(resolve(__dirname, '../public/samples', `${name}.csv`)));
const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe('tile layout', () => {
  const g = { ...graph([node('a', 'tile'), node('x', 'dedupe'), node('b', 'tile'), node('c', 'tile')]), layout: [{ id: 'c', wide: true }, { id: 'gone', wide: false }, { id: 'a', wide: false }] };
  it('keeps the saved order, drops unknown ids and appends new tiles', () => {
    expect(orderedTiles(g)).toEqual([{ id: 'c', wide: true }, { id: 'a', wide: false }, { id: 'b', wide: false }]);
  });
  it('shows a tile once even when saved twice', () => {
    const twice = { ...g, layout: [{ id: 'a', wide: true }, { id: 'a', wide: false }] };
    expect(ids(orderedTiles(twice))).toEqual(['a', 'b', 'c']);
  });
  it('moves a tile and stops at both ends', () => {
    expect(ids(moveTile(g, 'a', -1))).toEqual(['a', 'c', 'b']);
    expect(ids(moveTile(g, 'c', -1))).toEqual(['c', 'a', 'b']);
    expect(ids(moveTile(g, 'b', 1))).toEqual(['c', 'a', 'b']);
  });
  it('toggles width', () => {
    expect(toggleWide(g, 'a')[1]).toEqual({ id: 'a', wide: true });
  });
});

describe('saving the dashboard', () => {
  it('loads a version 1 pipeline, which has no layout', () => {
    const v1 = { nodes: [{ id: 'd', kind: 'dedupe', position: { x: 0, y: 0 }, config: { columns: [] } }], edges: [] };
    expect(restore(JSON.stringify(v1))).toMatchObject({ nodes: [{ id: 'd' }], layout: [] });
  });
  it('round-trips the example', () => {
    expect(restore(JSON.stringify(exampleGraph()))).toEqual(exampleGraph());
  });
  it.each([
    ['filter', { conditions: [null] }], ['filter', { conditions: [{ column: 'a', test: 'like', value: '', as: 'text' }] }],
    ['filter', { conditions: [{ column: 1, test: 'is', value: '', as: 'text' }] }], ['filter', { match: 'some' }],
    ['summarize', { measures: [{ fn: 'median', column: 'a' }] }], ['summarize', { measures: 'sum' }], ['summarize', { period: 'year' }],
    ['sort', { limit: '5' }], ['sort', { direction: 'up' }], ['tile', { decimals: '2' }], ['tile', { chart: 'pie' }], ['tile', { decimal: 'dot' }],
  ])('falls back to the example for a %s saved as %j', (kind, config) => {
    const saved = { nodes: [{ id: 'n', kind, position: { x: 0, y: 0 }, config }], edges: [] };
    expect(restore(JSON.stringify(saved))).toEqual(exampleGraph());
  });
  it.each([{ layout: 'wide' }, { layout: [{ id: 1, wide: true }] }, { layout: [{ id: 't', wide: 1 }] }])(
    'keeps the pipeline and forgets only the layout for %j',
    (extra) => {
      const nodes = [{ id: 't', kind: 'tile', position: { x: 0, y: 0 }, config: {} }];
      expect(restore(JSON.stringify({ nodes, edges: [], ...extra }))).toMatchObject({ nodes: [{ id: 't' }], layout: [] });
    },
  );
});

describe('example dashboard', () => {
  beforeAll(async () => {
    const { db } = await createNodeExecutor();
    useGraph.getState().reset();
    await useRuntime.getState().init(async () => db, async (name) => sample(name));
    await useRuntime.getState().run();
  });

  /** The same figures worked out from the files, without any SQL. */
  function expected() {
    const read = (name: string) => {
      const [head, ...lines] = new TextDecoder().decode(sample(name)).trim().split('\n').map((l) => l.split(','));
      return lines.map((line) => Object.fromEntries(head.map((h, i) => [h, line[i].trim()])));
    };
    const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
    const iso = (value: string) => {
      let parts: number[] | null = null;
      let m;
      if ((m = value.match(/^(\d{4})-(\d\d)-(\d\d)$/))) parts = [+m[1], +m[2], +m[3]];
      else if ((m = value.match(/^(\d\d)\/(\d\d)\/(\d{4})$/))) parts = [+m[3], +m[2], +m[1]];
      else if ((m = value.match(/^(\d\d)\.(\d\d)\.(\d\d)$/))) parts = [2000 + +m[3], +m[2], +m[1]];
      else if ((m = value.match(/^(\d{1,2}) (\w{3}) (\d{4})$/))) parts = [+m[3], months.indexOf(m[2]) + 1, +m[1]];
      if (!parts) return null;
      const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      return date.getUTCMonth() === parts[1] - 1 ? date.toISOString().slice(0, 10) : null;
    };
    const customers = new Map(read('customers').map((c) => [c.customer_id, c]));
    const orders = [...new Map(read('orders').map((o) => [Object.values(o).join('|'), o])).values()]
      .filter((o) => o.email && customers.has(o.customer_id));
    const plain = (cents: number) => (cents / 100).toFixed(2).replace(/\.?0+$/, '');
    const totals = (key: (o: Record<string, string>) => string | null) => {
      const sums = new Map<string, number>();
      for (const o of orders) {
        const k = key(o);
        if (k !== null) sums.set(k, (sums.get(k) ?? 0) + Math.round(Number(o.amount) * 100));
      }
      return [...sums].sort(([a], [b]) => (a < b ? -1 : 1));
    };
    const top = totals((o) => `${o.customer_id}|${customers.get(o.customer_id)!.name}`).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return {
      revenue: plain(totals(() => 'all')[0][1]),
      orders: String(orders.length),
      month: totals((o) => iso(o.order_date)?.slice(0, 7) ?? null).map(([k, v]) => [k, plain(v)]),
      segment: totals((o) => customers.get(o.customer_id)!.segment).map(([k, v]) => [k, plain(v)]),
      top: top.map(([k, v]) => [...k.split('|'), plain(v)]),
    };
  }

  it('shows the figures that the files add up to', async () => {
    const g = useGraph.getState();
    const read = (id: string) => {
      const config = g.nodes.find((n) => n.id === id)!.config as Configs['tile'];
      return useRuntime.getState().withDb((db) => tileData(db, compile(g), id, config));
    };
    const series = (data: TileData) => (data.chart === 'bar' || data.chart === 'line' ? data.points.map((p) => [p.label, p.text]) : data);
    const want = expected();
    expect(await read('t_revenue')).toMatchObject({ value: { text: want.revenue } });
    expect(await read('t_orders')).toMatchObject({ value: { text: want.orders } });
    expect(series(await read('t_month'))).toEqual(want.month);
    expect(series(await read('t_segment'))).toEqual(want.segment);
    expect(await read('t_top')).toMatchObject({ rows: want.top, omitted: 0 });
    expect(want.orders).toBe('962');
    expect(want.month).toHaveLength(12);
  });

  it('names the column a new file lacks and leaves no old figures current', async () => {
    const csv = 'order_id,customer_id,email,order_date\n1,C0001,a@x.com,2025-01-01\n';
    await useRuntime.getState().loadFile('orders', new File([csv], 'short.csv'));
    expect(useRuntime.getState().notice).toBe('Missing column "amount" in Group and summarize 1, Group and summarize 2, Group and summarize 3, Group and summarize 4');
    await useRuntime.getState().run();
    const { results } = useRuntime.getState();
    for (const id of ['totals', 't_revenue', 't_orders', 't_month', 't_segment', 't_top']) expect(results.get(id)!.status).not.toBe('ok');
    useGraph.getState().reset();
    expect(useRuntime.getState().notice).toBeNull();
  });

  it('names nodes behind the first one that stopped', async () => {
    useGraph.getState().reset();
    const csv = 'order_id,customer_id,email,amount\n1,C0001,a@x.com,5\n';
    await useRuntime.getState().loadFile('orders', new File([csv], 'undated.csv'));
    expect(useRuntime.getState().notice).toBe('Missing column "order_date" in Standardize dates, Filter, Group and summarize 2');
    useGraph.getState().reset();
  });

  it('names every missing column once, across both join inputs', async () => {
    await useRuntime.getState().loadFile('orders', new File(['order_id,email\n1,a@x.com\n'], 'bare.csv'));
    expect(useRuntime.getState().notice).toBe(
      'Missing columns "order_date", "customer_id", "amount" in Standardize dates, Join, Group and summarize 1, Filter, Group and summarize 2, Group and summarize 3, Group and summarize 4',
    );
    useGraph.getState().reset();
  });

  it('dismisses the notice', () => {
    useRuntime.setState({ notice: 'x' });
    useRuntime.getState().dismiss();
    expect(useRuntime.getState().notice).toBeNull();
  });
});

describe('moving tiles', () => {
  it('changes the stored order', () => {
    useGraph.getState().reset();
    useGraph.getState().moveTile('t_orders', -1);
    expect(ids(useGraph.getState().layout!).slice(0, 2)).toEqual(['t_orders', 't_revenue']);
    useGraph.getState().toggleWide('t_orders');
    expect(useGraph.getState().layout![0].wide).toBe(true);
  });
});
