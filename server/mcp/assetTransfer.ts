/**
 * The five attachment transfer tools (ADR 0019, operator decisions MT1–MT4): an
 * MCP client sends a file of up to 50 MiB in 512 KiB base64 chunks through
 * ordinary tool calls. The tools store bytes only; the client links the
 * returned URL with sotai_update_page. Off in demo mode, and only for a bearer
 * credential of /mcp: the in-process assistant never gets them.
 */
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { completeUpload } from '../assetTransfer/complete.js';
import { TRANSFER_CHUNK_BYTES, TRANSFER_MAX_FILE_BYTES } from '../assetTransfer/limits.js';
import { beginUpload, cancelUpload, getUpload, writeChunk } from '../assetTransfer/operations.js';
import { TransferError } from '../assetTransfer/session.js';
import { isDemoMode } from '../demo.js';
import { HttpError } from '../errors.js';
import { READ_ONLY, WRITE_DELETES, WRITE_IDEMPOTENT, type McpActor } from './metadata.js';
import { errorResult, structuredResult } from './results.js';

export const ASSET_TRANSFER_TOOL_NAMES = ['sotai_begin_asset_upload', 'sotai_write_asset_upload_chunk', 'sotai_get_asset_upload', 'sotai_complete_asset_upload', 'sotai_cancel_asset_upload'] as const;

const assetSchema = z.object({
  sha256: z.string(), size: z.number(), filename: z.string(), contentType: z.string(),
  insertion: z.enum(['image', 'link']), url: z.string(), path: z.string().optional(),
});

const statusSchema = z.object({
  uploadId: z.string(),
  state: z.enum(['receiving', 'ready', 'complete', 'cancelled', 'expired', 'failed']),
  size: z.number().optional(), chunkSize: z.number().optional(), nextOffset: z.number().optional(),
  expiresAt: z.string().optional(), absoluteExpiresAt: z.string().optional(),
  asset: assetSchema.optional(), reason: z.string().optional(), receiptExpiresAt: z.string().optional(),
});

const handle = z.object({ uploadId: z.string().max(128).describe('The uploadId that sotai_begin_asset_upload returned') }).strict();

const NEXT_STEP = 'Files above 512 KiB need several sotai_write_asset_upload_chunk calls. Generate the base64 with your file API, never by hand.';

/** A tool error with its code first; an unexpected failure gives no detail beyond its code. */
function refusal(error: unknown): CallToolResult {
  if (error instanceof TransferError) return errorResult(error.message);

  if (error instanceof HttpError && error.status === 401) return errorResult('permission_denied: the user is disabled or removed');

  if (error instanceof HttpError && error.code === 'storage_unavailable') return errorResult('storage_unavailable: the attachment store is unavailable; retry later');
  console.warn('[asset-transfer] operation failed:', error instanceof Error ? error.name : 'unknown');

  return errorResult('transfer_failed: the operation did not complete; call sotai_get_asset_upload and retry');
}

export function registerAssetTransfer(server: McpServer, actor: McpActor, hasWriteScope: boolean): void {
  const run = async (operation: (caller: NonNullable<McpActor['credential']>) => Promise<Record<string, unknown>>): Promise<CallToolResult> => {
    if (isDemoMode()) return errorResult('transfer_disabled: attachment transfer is off in the public demo');

    if (!actor.credential) return errorResult('transfer_unavailable: attachment transfer needs a personal access token or an OAuth connection on /mcp');

    if (!hasWriteScope) return errorResult('permission_denied: this action requires a token with write scope');

    try {
      return structuredResult(await operation(actor.credential));
    } catch (error) {
      return refusal(error);
    }
  };

  server.registerTool('sotai_begin_asset_upload', {
    title: 'Begin an attachment upload',
    description: `Starts uploading one file (0 to ${TRANSFER_MAX_FILE_BYTES} bytes) as an attachment for an existing document page you can edit. Send the file's exact byte length, its lowercase SHA-256 and a new random retryKey (at least 128 bits, 22 to 128 characters). Repeating this call with the same arguments returns the same upload. Then send chunks from nextOffset. ${NEXT_STEP}`,
    inputSchema: z.object({
      space: z.string().max(128).describe('Space slug'),
      pageId: z.string().max(128).describe('Id of the document page the file is for'),
      filename: z.string().max(1024).describe('File name; it becomes a safe label of at most 255 UTF-8 bytes'),
      size: z.number().describe('Exact file length in bytes'),
      sha256: z.string().max(64).describe('Lowercase hexadecimal SHA-256 of the whole file'),
      retryKey: z.string().max(256).describe('Your random key for this upload; repeat it to recover the upload after a lost answer'),
    }).strict(),
    outputSchema: statusSchema,
    annotations: { title: 'Begin an attachment upload', ...WRITE_IDEMPOTENT },
  }, (input) => run((caller) => beginUpload(caller, input)));

  server.registerTool('sotai_write_asset_upload_chunk', {
    title: 'Send an attachment chunk',
    description: `Sends the chunk at nextOffset: canonical padded base64 of exactly ${TRANSFER_CHUNK_BYTES} bytes, or of the remaining bytes for the last chunk. Send one chunk at a time. A repeated chunk with identical bytes is acknowledged again; on offset_conflict call sotai_get_asset_upload. The answer never contains bytes.`,
    inputSchema: z.object({
      uploadId: z.string().max(128).describe('The uploadId that sotai_begin_asset_upload returned'),
      offset: z.number().describe('Byte offset of this chunk: nextOffset'),
      dataBase64: z.string().describe('The chunk bytes as canonical padded base64'),
    }).strict(),
    outputSchema: statusSchema,
    annotations: { title: 'Send an attachment chunk', ...WRITE_IDEMPOTENT },
  }, ({ uploadId, offset, dataBase64 }) => run((caller) => writeChunk(caller, uploadId, offset, dataBase64)));

  server.registerTool('sotai_get_asset_upload', {
    title: 'Read an attachment upload',
    description: 'The upload state and the durable nextOffset to resume from; for a completed upload, the attachment (url, filename, insertion). Call it after a broken connection or a lost answer.',
    inputSchema: handle,
    outputSchema: statusSchema,
    annotations: { title: 'Read an attachment upload', ...READ_ONLY },
  }, ({ uploadId }) => run((caller) => getUpload(caller, uploadId)));

  server.registerTool('sotai_complete_asset_upload', {
    title: 'Complete an attachment upload',
    description: 'Checks the received bytes against the size and SHA-256 and publishes the attachment. Returns the attachment: link it with ![label](url) for insertion "image", else [label](url), through sotai_read_page and sotai_update_page. This tool never changes page text. Repeating it returns the same result.',
    inputSchema: handle,
    outputSchema: statusSchema,
    annotations: { title: 'Complete an attachment upload', ...WRITE_IDEMPOTENT },
  }, ({ uploadId }) => run((caller) => completeUpload(caller, uploadId)));

  server.registerTool('sotai_cancel_asset_upload', {
    title: 'Cancel an attachment upload',
    description: 'Cancels an unfinished upload and deletes its received bytes. An upload that already ended keeps its outcome. A completed attachment stays available.',
    inputSchema: handle,
    outputSchema: statusSchema,
    annotations: { title: 'Cancel an attachment upload', ...WRITE_DELETES },
  }, ({ uploadId }) => run((caller) => cancelUpload(caller, uploadId)));
}
