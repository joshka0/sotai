/**
 * Page-path helpers the content store needs: the committed body read and the
 * symlinked-parent check. They live here so `storage.ts` does not grow.
 */
import { query, queryOne } from '../db/pool.js';
import { badRequest, notFound } from '../errors.js';
import { titleFallback } from './pageTitle.js';
import type { PageKind } from '../../shared/contracts.js';


/** The committed whole-file text of a page (`page_content.body`) — the source of truth during layer 1. */
export async function readCommittedBody(id: string): Promise<string> {
  const row = await queryOne<{ body: string }>('SELECT body FROM page_content WHERE page_id = $1', [id]);

  if (!row) throw notFound('page');

  return row.body;
}


/** True when a live page already holds `relPath` (the row is the tree; a file may lag). */
export async function pagePathOccupied(space: string, relPath: string): Promise<boolean> {
  return Boolean(await queryOne(`SELECT 1 FROM pages_index WHERE space_slug=$1 AND path=$2
    UNION ALL SELECT 1 FROM space_files WHERE space_slug=$1 AND path=$2 AND NOT deleted
    UNION ALL SELECT 1 FROM authorization_nodes WHERE space=$1 AND path=$2 AND type='folder' AND NOT deleted LIMIT 1`,[space,relPath]));
}

export async function pageDirOccupied(space: string, dirRel: string): Promise<boolean> {
  return Boolean(await queryOne(`SELECT 1 FROM pages_index WHERE space_slug=$1 AND starts_with(path,$2)
    UNION ALL SELECT 1 FROM space_files WHERE space_slug=$1 AND starts_with(path,$2) AND NOT deleted
    UNION ALL SELECT 1 FROM authorization_nodes WHERE space=$1 AND (path=$3 OR starts_with(path,$2)) AND NOT deleted LIMIT 1`,[space,dirRel+'/',dirRel]));
}


/**
 * The first free path of `<parentPath>/<stem><ext>`, `<stem>-2<ext>`, ... in
 * one query, however many candidates are taken; the same occupancy as
 * pagePathOccupied.
 */
export async function uniqueRelPath(space: string, parentPath: string, stem: string, ext: string): Promise<string> {
  const base = parentPath ? `${parentPath}/${stem}` : stem;

  const taken = new Set((await query<{ path: string }>(`SELECT path FROM pages_index WHERE space_slug=$1 AND starts_with(path,$2)
    UNION SELECT path FROM space_files WHERE space_slug=$1 AND starts_with(path,$2) AND NOT deleted
    UNION SELECT path FROM authorization_nodes WHERE space=$1 AND starts_with(path,$2) AND type='folder' AND NOT deleted`, [space, base])).map((row) => row.path));

  let rel = `${base}${ext}`;

  for (let n = 2; taken.has(rel); n++) rel = `${base}-${n}${ext}`;

  return rel;
}


export function pathDerivedTitle(kind: string, relPath: string): string | null {
  return ['base', 'pdf', 'office', 'artifact'].includes(kind) ? titleFallback(relPath, kind as PageKind) : null;
}
