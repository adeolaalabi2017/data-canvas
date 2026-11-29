import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { compile } from '../src/engine/compile';
import { exampleGraph, restore, STORAGE_KEY, useGraph } from '../src/store/graph';
import { useRuntime } from '../src/store/runtime';
import { createNodeExecutor } from './nodeExecutor';

const root = resolve(__dirname, '..');
const sample = (name: string) => new Uint8Array(readFileSync(resolve(root, 'public/samples', `${name}.csv`)));

describe('sample data', () => {
  it('is generated identically every time', () => {
    execFileSync('node', ['scripts/make-samples.mjs'], { cwd: root });
    const first = [sample('orders'), sample('customers')];
    execFileSync('node', ['scripts/make-samples.mjs'], { cwd: root });
    expect([sample('orders'), sample('customers')]).toEqual(first);
  });
});

describe('example graph', () => {
  it('compiles with every step ready', () => {
    const steps = compile(exampleGraph());
    expect(steps).toHaveLength(18);
    expect(steps.filter((s) => s.status !== 'ready')).toEqual([]);
  });
});

describe('graph store', () => {
  beforeEach(() => useGraph.getState().reset());

  it('removes a node together with its wires', () => {
    const [first] = useGraph.getState().edges;
    useGraph.getState().removeNode(first.target);
    const { edges } = useGraph.getState();
    expect(edges.some((e) => e.source === first.target || e.target === first.target)).toBe(false);
  });

  it('refuses a bad connection and says why', () => {
    const { nodes, connect, edges } = useGraph.getState();
    expect(connect(nodes[0].id, nodes[0].id, 0)).toBe('A node cannot feed itself');
    expect(useGraph.getState().edges).toEqual(edges);
  });

  it('resets to the example', () => {
    useGraph.getState().addNode('dedupe', { x: 1, y: 2 });
    useGraph.getState().reset();
    expect(useGraph.getState().nodes).toEqual(exampleGraph().nodes);
  });

  it('restores a saved graph, forgetting user files but keeping samples', () => {
    const saved = exampleGraph();
    const mine = saved.nodes[0];
    if (mine.kind !== 'source') throw new Error('expected a source first');
    mine.config = { fileId: 'file_1', fileName: 'mine.csv', sample: null, columns: ['a'] };
    const [first, second] = restore(JSON.stringify(saved)).nodes;
    expect(first.config).toMatchObject({ fileId: null, fileName: 'mine.csv' });
    expect(second.config).toMatchObject({ sample: 'customers', fileId: 'sample_customers' });
  });

  it.each(['not json', '{"nodes":5}', '{"nodes":[{"id":"a","kind":"nope"}],"edges":[]}'])('falls back to the example for %s', (raw) => {
    expect(restore(raw)).toEqual(exampleGraph());
  });

  it.each([
    { columns: null }, { columns: 'abc' }, { columns: [1] },
  ])('falls back to the example for a dedupe saved as %j', (config) => {
    const saved = { nodes: [{ id: 'd', kind: 'dedupe', position: { x: 0, y: 0 }, config }], edges: [] };
    expect(restore(JSON.stringify(saved))).toEqual(exampleGraph());
  });

  it.each([
    ['missing', { fill: 5 }], ['missing', { mode: 'explode' }], ['source', { sample: 'secrets' }], ['source', { fileId: 7 }],
  ])('falls back to the example for a %s saved as %j', (kind, config) => {
    const saved = { nodes: [{ id: 'n', kind, position: { x: 0, y: 0 }, config }], edges: [] };
    expect(restore(JSON.stringify(saved))).toEqual(exampleGraph());
  });

  it('saves changes', () => {
    const saved = new Map<string, string>();
    vi.stubGlobal('localStorage', { setItem: (k: string, v: string) => saved.set(k, v), getItem: () => null });
    const id = useGraph.getState().addNode('dedupe', { x: 1, y: 2 });
    expect(saved.get(STORAGE_KEY)).toContain(id);
    vi.unstubAllGlobals();
  });
});

describe('runtime', () => {
  beforeAll(async () => {
    const { db } = await createNodeExecutor();
    useGraph.getState().reset();
    await useRuntime.getState().init(async () => db, async (name) => sample(name));
  });

  it('runs the example on the samples with the expected counts', async () => {
    await useRuntime.getState().run();
    const { results } = useRuntime.getState();
    const rows = ['orders', 'customers', 'dedupe', 'missing', 'dates', 'join', 'output'].map((id) => results.get(id)?.rows);
    expect(rows).toEqual([1050, 200, 1000, 970, 970, 962, 962]);
    expect(results.get('dates')!.unparsed).toBe(12);
  });

  it('loads a user file into a source', async () => {
    await useRuntime.getState().loadFile('orders', new File(['a,b\n1,2\n'], 'mine.csv'));
    expect(useGraph.getState().nodes[0].config).toMatchObject({ fileName: 'mine.csv', sample: null, columns: ['a', 'b'] });
  });

  it('reports an unreadable file on its node and keeps the old data', async () => {
    const before = useGraph.getState().nodes[0].config;
    await useRuntime.getState().loadFile('orders', new File([], 'empty.csv'));
    expect(useRuntime.getState().loadErrors.orders).toBe('The file is empty');
    expect(useGraph.getState().nodes[0].config).toEqual(before);
  });

  it('forgets a file error once the node is reset', async () => {
    await useRuntime.getState().loadFile('orders', new File([], 'empty.csv'));
    useGraph.getState().reset();
    expect(useRuntime.getState().loadErrors).toEqual({});
  });

  it('stops showing as running when a run throws', async () => {
    useGraph.getState().updateConfig<'dedupe'>('dedupe', { columns: null as unknown as string[] });
    await expect(useRuntime.getState().run()).rejects.toThrow();
    expect(useRuntime.getState().running).toBe(false);
    useGraph.getState().reset();
  });

  it('tracks the engine download while booting', async () => {
    const seen: unknown[] = [];
    const { db } = await createNodeExecutor();
    await useRuntime.getState().init(async (onProgress) => {
      seen.push(useRuntime.getState().download);
      onProgress(0.4);
      seen.push(useRuntime.getState().download);
      return db;
    }, async (name) => sample(name));
    expect(seen).toEqual([null, 0.4]);
    expect(useRuntime.getState()).toMatchObject({ engine: 'ready', download: null });
  });

  it('reports a failed engine', async () => {
    await useRuntime.getState().init(async () => { throw new Error('no wasm'); }, async () => new Uint8Array());
    expect(useRuntime.getState()).toMatchObject({ engine: 'failed', engineError: 'no wasm' });
  });
});
