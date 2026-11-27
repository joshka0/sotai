/**
 * Page history on `page_versions` (ADR 0007, layer 1). The wire shape is the
 * coordinator amendment's: `GET /api/pages/:id/history` answers
 * `{history: [{rev, createdAt}]}` newest first, and a version read answers
 * `{body}` with the whole file text of that revision.
 */
import { query, queryOne } from '../db/pool.js';

export interface PageVersionInfo {
  rev: number;
  createdAt: string;
}

export async function listPageVersions(pageId: string): Promise<PageVersionInfo[]> {
  const rows = await query<{ rev: string | number; created_at: string }>(
    'SELECT rev, created_at FROM page_versions WHERE page_id = $1 ORDER BY rev DESC',
    [pageId],
  );

  return rows.map((row) => ({ rev: Number(row.rev), createdAt: new Date(row.created_at).toISOString() }));
}

export async function readPageVersion(pageId: string, rev: number): Promise<string | undefined> {
  const row = await queryOne<{ body: string }>('SELECT body FROM page_versions WHERE page_id = $1 AND rev = $2', [pageId, rev]);

  return row?.body;
}

export async function readFileVersion(pageId: string, rev: number) {
  return queryOne<{path:string;blob_sha256:string|null;artifact_sha256:string|null;size:string}>(
    `SELECT v.path,v.blob_sha256,v.artifact_sha256,COALESCE(a.size,b.size)::text AS size FROM page_versions v
     LEFT JOIN assets a ON a.sha256=v.blob_sha256 LEFT JOIN html_artifact_blobs b ON b.sha256=v.artifact_sha256
     WHERE v.page_id=$1 AND v.rev=$2 AND (a.sha256 IS NOT NULL OR b.sha256 IS NOT NULL)`,[pageId,rev]);
}
