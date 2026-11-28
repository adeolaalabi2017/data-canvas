/**
 * Fetches a file and reports the share received, in whole percents from 0 to 1.
 * The expected size is the uncompressed one: Content-Length describes the compressed
 * transfer on most hosts, while the bytes read here are already decompressed.
 */
export async function fetchWithProgress(
  url: string,
  expectedBytes: number,
  onProgress: (fraction: number) => void,
  fetcher: (url: string) => Promise<Response> = (u) => fetch(u),
): Promise<Blob> {
  const response = await fetcher(url);
  if (!response.ok || !response.body) throw new Error(`Could not download the data engine (${response.status})`);

  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  let percent = 0;
  onProgress(0);
  const reader = response.body.getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value as Uint8Array<ArrayBuffer>);
    received += part.value.byteLength;
    const next = Math.min(100, Math.floor((received / expectedBytes) * 100));
    if (next === percent) continue;
    percent = next;
    onProgress(percent / 100);
  }
  return new Blob(chunks, { type: 'application/wasm' });
}
