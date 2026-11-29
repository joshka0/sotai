import type { TagPagesResponse } from "../../shared/contracts.js";
import { normalizeSearchTag } from "../../shared/searchQuery.js";
import { query } from "../db/pool.js";
import { badRequest } from "../errors.js";
import { sqlParam, visiblePagesSql, type PageViewer } from "../authorization/visibility.js";


export const escapeLike = (s: string): string => s.replace(/[\\%_]/g, '\\$&');


export const TAG_PAGES_DEFAULT_LIMIT = 100;

export const TAG_PAGES_MAX_LIMIT = 500;

export const MAX_OFFSET = 1_000_000;


export function clampTagPagesLimit(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;

  if (!Number.isFinite(n)) return TAG_PAGES_DEFAULT_LIMIT;

  return Math.min(TAG_PAGES_MAX_LIMIT, Math.max(1, Math.floor(n)));
}


export function clampTagPagesOffset(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN;

  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), MAX_OFFSET) : 0;
}


// ---------------------------------------------------------------------------
// Listing
// ---------------------------------------------------------------------------

export interface TagPageRow {
  id: string;
  path: string;
  title: string;
  updated_at: string;
  sources: Array<'body' | 'frontmatter'>;
}


/** The pages of `space` the viewer may read that carry `tag` or a child of it; by title, then path. */
export async function listTagPages(space: string, rawTag: string, viewer: PageViewer, page: { limit: number; offset: number }): Promise<TagPagesResponse> {
  const tag = normalizeSearchTag(rawTag);

  if (!tag) throw badRequest('invalid tag');
  const params: unknown[] = [space, tag, `${escapeLike(tag)}/%`];
  const visible = await visiblePagesSql('p', viewer, params, { excludeTemplates: true });

  const from = `FROM page_tags t JOIN pages_index p ON p.id = t.page_id
      WHERE p.space_slug = $1 AND (t.tag = $2 OR t.tag LIKE $3) AND ${visible}`;

  const total = (await query<{ n: number }>(`SELECT COUNT(DISTINCT p.id)::int AS n ${from}`, params))[0]?.n ?? 0;
  const listParams = [...params];
  const limit = sqlParam(listParams, page.limit);
  const offset = sqlParam(listParams, page.offset);

  const rows = await query<TagPageRow>(
    `SELECT p.id, p.path, p.title, p.updated_at, array_agg(DISTINCT t.source ORDER BY t.source) AS sources
      ${from}
      GROUP BY p.id, p.path, p.title, p.updated_at
      ORDER BY p.title, p.path
      LIMIT ${limit} OFFSET ${offset}`,
    listParams,
  );

  return {
    tag,
    pages: rows.map((r) => ({ id: r.id, path: r.path, title: r.title, updatedAt: new Date(r.updated_at).toISOString(), sources: r.sources })),
    total,
  };
}

