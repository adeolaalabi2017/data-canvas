import { fetchWithProgress } from './download';

const CACHE_NAME = 'data-canvas-engine';

interface Sources {
  /** Absent outside secure contexts. */
  storage: CacheStorage | undefined;
  fetcher?: (url: string) => Promise<Response>;
}

/**
 * Returns the engine file from the browser cache, downloading it only when needed.
 * The file name carries a content hash, so a stored copy stays valid across deploys.
 * Caching is best effort: any storage problem falls back to a plain download.
 */
export async function loadEngine(
  url: string,
  expectedBytes: number,
  onProgress: (fraction: number) => void,
  { storage, fetcher }: Sources = { storage: globalThis.caches },
): Promise<Blob> {
  const cache = await storage?.open(CACHE_NAME).catch(() => undefined);
  const stored = await cache?.match(url).then((hit) => hit?.blob()).catch(() => undefined);
  if (stored?.size === expectedBytes) return new Blob([stored], { type: 'application/wasm' });

  const blob = await fetchWithProgress(url, expectedBytes, onProgress, fetcher);
  if (cache && blob.size === expectedBytes) {
    try {
      // Only one engine is ever needed, so older ones go first to free space.
      for (const key of await cache.keys()) await cache.delete(key);
      await cache.put(url, new Response(blob));
    } catch {
      // Storage full or blocked: the next visit downloads again.
    }
  }
  return blob;
}
