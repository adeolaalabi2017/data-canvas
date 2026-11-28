import { describe, expect, it } from 'vitest';
import { fetchWithProgress } from '../src/engine/download';

const served = (chunks: number[], init?: ResponseInit) => async () =>
  new Response(
    new ReadableStream({
      start(controller) {
        chunks.forEach((size, i) => controller.enqueue(new Uint8Array(size).fill(i + 1)));
        controller.close();
      },
    }),
    init,
  );

describe('download with progress', () => {
  it('reports the share received and returns every byte', async () => {
    const seen: number[] = [];
    const blob = await fetchWithProgress('x.wasm', 100, (f) => seen.push(f), served([25, 25, 50]));
    expect(seen).toEqual([0, 0.25, 0.5, 1]);
    expect(blob.type).toBe('application/wasm');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect([bytes.length, bytes[0], bytes[25], bytes[99]]).toEqual([100, 1, 2, 3]);
  });

  it('reports each whole percent once', async () => {
    const seen: number[] = [];
    await fetchWithProgress('x.wasm', 1000, (f) => seen.push(f), served([4, 1, 1, 994]));
    expect(seen).toEqual([0, 1]);
  });

  it('never passes 100% when the file is larger than expected', async () => {
    const seen: number[] = [];
    await fetchWithProgress('x.wasm', 10, (f) => seen.push(f), served([8, 8, 8]));
    expect(seen).toEqual([0, 0.8, 1]);
  });

  it('fails with the status when the server refuses', async () => {
    await expect(fetchWithProgress('x.wasm', 10, () => {}, served([1], { status: 404 }))).rejects.toThrow(
      'Could not download the data engine (404)',
    );
  });
});
