/**
 * Content ingest contract (ADR 0019): the one attachment upload result, the
 * Markdown import request and the common import job. The browser editor, the
 * REST upload route, the MCP transfer tools and the Markdown importer share
 * these shapes. See docs/design/content-ingest.md.
 */
import { z } from 'zod';

/** One MiB, as every ingest bound counts it. */
export const MIB = 1048576;

/** The largest decoded attachment, inclusive (operator decision D4). */
export const ATTACHMENT_MAX_BYTES = 52428800;

/** The largest safe attachment name, in UTF-8 bytes. */
export const ATTACHMENT_NAME_MAX_BYTES = 255;

/**
 * POST /api/spaces/:space/assets and sotai_complete_asset_upload. `insertion` says how
 * a page should reference the file: `image` only for bytes served as an inline
 * image. `path` exists only in tree mode (asset mode `repo`); `url` then uses
 * `/files/<space>/<path>`. `filename` and `contentType` are the stored metadata
 * that the serving routes use, which can be another upload's for equal bytes.
 */
export const uploadedAssetSchema = z.object({
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  size: z.number().int().nonnegative(),
  filename: z.string(),
  contentType: z.string(),
  insertion: z.enum(['image', 'link']),
  url: z.string(),
  path: z.string().optional(),
}).strict();

export type UploadAssetResponse = z.infer<typeof uploadedAssetSchema>;

/** Canonical page and space identifiers in upload requests: anything else is malformed. */
export const INGEST_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

// ---------- Markdown import (layers 3 and 4) ----------

/** The fixed Markdown import bounds (operator decision D4). Bounds are inclusive. */
export const MARKDOWN_IMPORT_LIMITS = {
  zipBytes: 50 * MIB,
  inputBytes: 250 * MIB,
  entries: 5000,
  pages: 2000,
  markdownBytes: MIB,
  attachmentBytes: ATTACHMENT_MAX_BYTES,
  pathBytes: 1024,
  pathComponents: 32,
  expansionRatio: 100,
  transferMs: 300000,
  conversionMs: 300000,
} as const;

const manifestFileSchema = z.object({ path: z.string(), size: z.number().int().nonnegative(), field: z.string().regex(/^file\d{1,5}$/) }).strict();

/**
 * The first multipart field of POST /api/import/markdown. Folder input lists
 * each file and the name of the part that carries its bytes; zip input sends
 * one `archive` part instead. `retryKey` recovers the same job after a lost
 * start response, for the same initiating actor only.
 */
export const markdownImportManifestSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('folder'), name: z.string().min(1).max(255), targetSpace: z.string().min(1).max(128), targetPath: z.string().max(1024), retryKey: z.string().min(1).max(128), files: z.array(manifestFileSchema).max(5000) }).strict(),
  z.object({ kind: z.literal('zip'), name: z.string().min(1).max(255), targetSpace: z.string().min(1).max(128), targetPath: z.string().max(1024), retryKey: z.string().min(1).max(128) }).strict(),
]);

export type MarkdownImportManifest = z.infer<typeof markdownImportManifestSchema>;

/** Why an input, a job or one entry of its report was refused. Stable for clients and tests. */
export const importReasonCodeSchema = z.enum([
  'invalid_path', 'path_collision', 'invalid_archive', 'limit_exceeded', 'invalid_manifest',
  'reserved_destination', 'invalid_destination', 'destination_missing', 'busy', 'interrupted', 'timeout', 'forbidden',
  'parent_failed', 'unreferenced_file', 'unsupported_file', 'reserved_file', 'invalid_text',
  'invalid_front_matter', 'invalid_name', 'attachment_missing', 'attachment_failed', 'commit_failed',
  'source_failed', 'unclassified',
]);

export type ImportReasonCode = z.infer<typeof importReasonCodeSchema>;

/**
 * GET /api/import/markdown/destinations?space=<slug>: where a Markdown import
 * may go in that space. The space root (path '') comes first, then every live
 * folder in which the caller may create pages. Pages are never destinations.
 */
export const importDestinationSchema = z.object({ path: z.string(), name: z.string() }).strict();

export type ImportDestination = z.infer<typeof importDestinationSchema>;

export const importDestinationsResponseSchema = z.object({ destinations: z.array(importDestinationSchema) }).strict();

export type ImportDestinationsResponse = z.infer<typeof importDestinationsResponseSchema>;
