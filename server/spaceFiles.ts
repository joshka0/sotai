import type { SpaceFileInfo, SpaceFilesResponse } from '../shared/contracts.js';
import { sqlParam, visiblePagesSql, type PageViewer } from './authorization/visibility.js';
import { query, queryOne } from './db/pool.js';
import * as pageIndex from './indexV2/store.js';

// ---------------------------------------------------------------------------
// GET /api/spaces/:space/files
// ---------------------------------------------------------------------------

export const FILES_DEFAULT_LIMIT = 100;

export const FILES_MAX_LIMIT = 500;

/** `?limit=` -> 1..500, default 100. */
export function clampFilesLimit(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;

  if (!Number.isFinite(n)) return FILES_DEFAULT_LIMIT;

  return Math.min(FILES_MAX_LIMIT, Math.max(1, Math.floor(n)));
}

/** `?prefix=` names a folder: `assets`, `assets/` and `/assets/` all mean "under assets/". Empty: the whole space. */
export function normalizeFilesPrefix(raw: string): string {
  const trimmed = raw.trim().replace(/^\/+/, '').replace(/\/{2,}/g, '/');

  if (!trimmed) return '';

  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
}

export interface ListFilesOptions {
  prefix: string;
  q: string;
  limit: number;
  offset: number;
}

/** The asset links into `f.path` from pages of the space; `visible` narrows the sources. */
function referencingSources(visible: string | null): string {
  return `SELECT 1 FROM page_links l JOIN pages_index s ON s.id = l.source_page_id
           WHERE l.kind = 'asset' AND l.target_path = f.path AND s.space_slug = f.space_slug${visible ? ` AND ${visible}` : ''}`;
}

export async function listSpaceFiles(space: string, viewer: PageViewer, options: ListFilesOptions): Promise<SpaceFilesResponse> {
  const params: unknown[] = [space];
  const conditions = [`f.space_slug = $1`, `f.path !~ '(^|/)\\.'`];
  const prefix = normalizeFilesPrefix(options.prefix);

  if (prefix) conditions.push(`left(f.path, length(${sqlParam(params, prefix)})) = $${params.length}`);
  const q = options.q.trim();

  if (q) conditions.push(`strpos(lower(f.path), lower(${sqlParam(params, q)})) > 0`);
  // A file only hidden pages reference is hidden too (fileAccess.ts would not serve it to this caller either).
  const anyVisible = await visiblePagesSql('s', viewer, params);
  conditions.push(`(NOT EXISTS (${referencingSources(null)}) OR EXISTS (${referencingSources(anyVisible)}))`);
  const where = conditions.join(' AND ');

  const total = await queryOne<{ n: number }>(`SELECT COUNT(*)::int AS n FROM space_files f WHERE ${where}`, params);

  const listParams = [...params];
  const counted = await visiblePagesSql('s', viewer, listParams, { excludeTemplates: true });
  const limit = sqlParam(listParams, options.limit);
  const offset = sqlParam(listParams, options.offset);

  const rows = await query<{ path: string; size: string; mtime: Date; referenced_by: number }>(
    `SELECT f.path, f.size, f.mtime,
            (SELECT COUNT(DISTINCT s.id)::int FROM page_links l JOIN pages_index s ON s.id = l.source_page_id
              WHERE l.kind = 'asset' AND l.target_path = f.path AND s.space_slug = f.space_slug AND ${counted}) AS referenced_by
       FROM space_files f
      WHERE ${where}
      ORDER BY f.path
      LIMIT ${limit} OFFSET ${offset}`,
    listParams,
  );

  const files: SpaceFileInfo[] = rows.map((r) => ({
    path: r.path,
    size: Number(r.size),
    updatedAt: new Date(r.mtime).toISOString(),
    referencedBy: r.referenced_by,
  }));

  return { files, total: total?.n ?? 0 };
}
