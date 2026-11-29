/**
 * Chunk argument checks that run before any decoded buffer exists, and the
 * per-process bound on chunk handlers. The request body itself is bounded by
 * the /mcp route (1 MiB) before the tool runs.
 */
import { TRANSFER_CHUNK_BYTES, TRANSFER_DECODES_PER_PROCESS, TRANSFER_ENCODED_CHUNK_CHARACTERS } from './limits.js';

const CANONICAL_BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

/** A nonnegative safe integer on a chunk boundary. */
export function validChunkOffset(offset: number): boolean {
  return Number.isSafeInteger(offset) && offset >= 0 && offset % TRANSFER_CHUNK_BYTES === 0;
}

/**
 * The decoded bytes of canonical padded base64, or null. The length bound comes
 * first, so an oversized string is never decoded. A round trip rejects
 * noncanonical pad bits; whitespace, URL-safe letters and data URLs fail the pattern.
 */
export function decodeChunk(text: string): Buffer | null {
  if (text.length === 0 || text.length > TRANSFER_ENCODED_CHUNK_CHARACTERS || text.length % 4 !== 0) return null;

  if (!CANONICAL_BASE64.test(text)) return null;
  const bytes = Buffer.from(text, 'base64');

  if (bytes.length === 0 || bytes.length > TRANSFER_CHUNK_BYTES || bytes.toString('base64') !== text) return null;

  return bytes;
}

let active = 0;

/**
 * Runs one chunk handler, from decoding to its commit, when fewer than
 * TRANSFER_DECODES_PER_PROCESS handlers run; otherwise null at once. Nothing waits
 * in a queue holding a buffer. The slot is released on every exit.
 */
export async function withDecodeSlot<A>(handler: () => Promise<A>): Promise<A | null> {
  if (active >= TRANSFER_DECODES_PER_PROCESS) return null;
  active++;

  try {
    return await handler();
  } finally {
    active--;
  }
}
