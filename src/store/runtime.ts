import { create } from 'zustand';
import type { SqlExecutor } from '../engine/executor';
import { compile } from '../engine/compile';
import { loadSource, runPipeline, type NodeResult } from '../engine/run';
import type { SampleName } from '../nodes/types';
import { sampleConfig, useGraph } from './graph';
import { swapProblems } from './swap';

type CreateExecutor = (onProgress: (fraction: number) => void) => Promise<SqlExecutor>;
type FetchSample = (name: SampleName) => Promise<Uint8Array>;

interface RuntimeState {
  engine: 'booting' | 'ready' | 'failed';
  engineError: string | null;
  /** Share of the engine downloaded while booting; null before it starts and afterwards. */
  download: number | null;
  running: boolean;
  results: Map<string, NodeResult>;
  /** File problems, by source node id. */
  loadErrors: Record<string, string>;
  /** What a newly chosen file lacks, until it is resolved or dismissed. */
  notice: string | null;
  dismiss(): void;
  init(create: CreateExecutor, fetchSample: FetchSample): Promise<void>;
  loadFile(nodeId: string, file: File): Promise<void>;
  useSample(nodeId: string, name: SampleName): void;
  run(): Promise<void>;
  /** Runs one task against the database after all earlier ones have finished. */
  withDb<T>(task: (db: SqlExecutor) => Promise<T>): Promise<T>;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error)).split('\n')[0];

let db: SqlExecutor | null = null;
let getSample: FetchSample;
let queue: Promise<unknown> = Promise.resolve();
let latestRun = 0;
const loadedSamples = new Set<SampleName>();

export const useRuntime = create<RuntimeState>()((set, get) => ({
  engine: 'booting',
  engineError: null,
  download: null,
  running: false,
  results: new Map(),
  loadErrors: {},
  notice: null,
  dismiss: () => set({ notice: null }),

  async init(createExecutor, fetchSample) {
    set({ engine: 'booting', engineError: null, download: null });
    getSample = fetchSample;
    loadedSamples.clear();
    try {
      db = await createExecutor((download) => set({ download }));
      set({ engine: 'ready', download: null, results: new Map() });
    } catch (error) {
      db = null;
      set({ engine: 'failed', download: null, engineError: message(error) });
    }
  },

  withDb(task) {
    const next = queue.then(() => {
      if (!db) throw new Error('The data engine is not ready');
      return task(db);
    });
    queue = next.catch(() => undefined);
    return next;
  },

  async loadFile(nodeId, file) {
    const { [nodeId]: _cleared, ...others } = get().loadErrors;
    set({ loadErrors: others });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const fileId = `file_${Math.random().toString(36).slice(2, 10)}`;
      const columns = await get().withDb((database) => loadSource(database, fileId, bytes));
      useGraph.getState().updateConfig<'source'>(nodeId, { fileId, fileName: file.name, sample: null, columns });
      const graph = useGraph.getState();
      set({ notice: swapProblems(graph, compile(graph)) });
    } catch (error) {
      set((s) => ({ loadErrors: { ...s.loadErrors, [nodeId]: message(error) } }));
    }
  },

  useSample(nodeId, name) {
    const { [nodeId]: _cleared, ...others } = get().loadErrors;
    set({ loadErrors: others });
    useGraph.getState().updateConfig<'source'>(nodeId, sampleConfig(name));
  },

  async run() {
    if (get().engine !== 'ready') return;
    const id = ++latestRun;
    const isStale = () => id !== latestRun;
    set({ running: true });
    const task = get().withDb(async (database) => {
      if (isStale()) return;
      const graph = useGraph.getState();
      for (const node of graph.nodes) {
        if (node.kind !== 'source' || !node.config.sample || loadedSamples.has(node.config.sample)) continue;
        const name = node.config.sample;
        try {
          await loadSource(database, `sample_${name}`, await getSample(name));
          loadedSamples.add(name);
        } catch (error) {
          set((s) => ({ loadErrors: { ...s.loadErrors, [node.id]: message(error) } }));
        }
      }
      const results = await runPipeline(database, graph, get().results, isStale);
      if (results) set({ results });
    });
    try {
      await task;
    } finally {
      if (!isStale()) set({ running: false });
    }
  },
}));

// A file error belongs to the settings it happened under.
useGraph.subscribe(({ nodes }, before) => {
  if (nodes === before.nodes) return;
  const { loadErrors } = useRuntime.getState();
  const unchanged = Object.entries(loadErrors).filter(([id]) => {
    const config = nodes.find((n) => n.id === id)?.config;
    return config !== undefined && config === before.nodes.find((n) => n.id === id)?.config;
  });
  if (unchanged.length !== Object.keys(loadErrors).length) useRuntime.setState({ loadErrors: Object.fromEntries(unchanged) });
});

// The notice follows the pipeline: fixing it, or resetting, clears it.
useGraph.subscribe((graph, before) => {
  if ((graph.nodes === before.nodes && graph.edges === before.edges) || !useRuntime.getState().notice) return;
  useRuntime.setState({ notice: swapProblems(graph, compile(graph)) });
});
