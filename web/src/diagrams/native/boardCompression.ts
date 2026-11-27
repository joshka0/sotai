export async function deflateBoardScene(input: Uint8Array, signal: AbortSignal): Promise<Uint8Array> {
  signal.throwIfAborted();

  const stream = new Blob([new Uint8Array(input)]).stream()
    .pipeThrough(new CompressionStream('deflate'), { signal });

  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  signal.throwIfAborted();

  return compressed;
}
