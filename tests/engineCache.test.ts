import { describe, expect, it } from 'vitest';
import { loadEngine } from '../src/engine/engineCache';

function memoryCaches(initial: Record<string, number> = {}) {
  const entries = new Map(Object.entries(initial).map(([url, size]) => [url, new Uint8Array(size)]));
  const cache = {
    async match(url: string) {
      const bytes = entries.get(url);
      return bytes && new Response(bytes);
    },
    async put(url: string, response: Response) {
      entries.set(url, new Uint8Array(await response.arrayBuffer()));
    },
    async keys() {
      return [...entries.keys()];
    },
    async delete(url: string) {
      return entries.delete(url);
    },
  };
  return { entries, storage: { open: async () => cache } as unknown as CacheStorage };
}

function server(size: number, status = 200) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    return new Response(new Uint8Array(size), { status });
  };
  return { calls, fetcher };
}

describe('engine cache', () => {
  it('downloads once, then serves the stored copy without reporting progress', async () => {
    const { storage } = memoryCaches();
    const { calls, fetcher } = server(8);
    await loadEngine('/e1.wasm', 8, () => {}, { storage, fetcher });
    const seen: number[] = [];
    const again = await loadEngine('/e1.wasm', 8, (f) => seen.push(f), { storage, fetcher });
    expect([calls.length, seen, again.size, again.type]).toEqual([1, [], 8, 'application/wasm']);
  });

  it('replaces an older engine', async () => {
    const { entries, storage } = memoryCaches({ '/old.wasm': 8 });
    await loadEngine('/new.wasm', 8, () => {}, { storage, fetcher: server(8).fetcher });
    expect([...entries.keys()]).toEqual(['/new.wasm']);
  });

  it('downloads again when the stored copy has the wrong size', async () => {
    const { entries, storage } = memoryCaches({ '/e.wasm': 3 });
    const { calls, fetcher } = server(8);
    const blob = await loadEngine('/e.wasm', 8, () => {}, { storage, fetcher });
    expect([calls.length, blob.size, entries.get('/e.wasm')!.length]).toEqual([1, 8, 8]);
  });

  it('does not store a cut-off download', async () => {
    const { entries, storage } = memoryCaches();
    await loadEngine('/e.wasm', 8, () => {}, { storage, fetcher: server(5).fetcher });
    expect(entries.size).toBe(0);
  });

  it('does not store a refused download', async () => {
    const { entries, storage } = memoryCaches();
    await expect(loadEngine('/e.wasm', 8, () => {}, { storage, fetcher: server(8, 500).fetcher })).rejects.toThrow('(500)');
    expect(entries.size).toBe(0);
  });

  it.each([
    ['is unavailable', undefined],
    ['cannot be opened', { open: async () => { throw new Error('blocked'); } } as unknown as CacheStorage],
    ['is full', { open: async () => ({ match: async () => undefined, keys: async () => [], put: async () => { throw new Error('quota'); } }) } as unknown as CacheStorage],
  ])('still loads when storage %s', async (_name, storage) => {
    const blob = await loadEngine('/e.wasm', 8, () => {}, { storage, fetcher: server(8).fetcher });
    expect(blob.size).toBe(8);
  });
});
