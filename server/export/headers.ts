import type { FastifyReply } from 'fastify';
import type { ExportTruncation } from './limits.js';

/**
 * Non-ASCII filenames (uk titles are the norm here) break Node outright on
 * a raw header value — same ASCII-fallback + RFC 5987 pair the public asset
 * route in server/index.ts already uses.
 */
export function contentDisposition(kind: 'inline' | 'attachment', filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '') || 'export';

  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * The "field in API responses" half of the truncation contract (the other
 * half is the HTML comment inside the markdown itself). These endpoints
 * return a file, not JSON, so the structured signal is a header — always
 * present, never silent.
 */
export function setExportHeaders(reply: FastifyReply, pageCount: number, truncation: ExportTruncation | null): void {
  reply.header('X-Sotai-Export-Pages', String(pageCount));
  reply.header('X-Sotai-Export-Truncated', truncation ? truncation.reason : 'false');

  if (truncation) reply.header('X-Sotai-Export-Truncation-Detail', truncation.message.replace(/[^\x20-\x7e]/g, '_'));
}

