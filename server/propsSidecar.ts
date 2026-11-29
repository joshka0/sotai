/** YAML properties for kinds whose body has no frontmatter, stored on the content row. */
import type { PageKind } from '../shared/contracts.js';
import { writeFrontmatterKeys, type FrontmatterKeyEdit } from './frontmatter.js';
import { queryOne, type Db } from './db/pool.js';
import { writePageContent } from './content/pageContent.js';
import { notFound } from './errors.js';

export const SIDECAR_DIR = '.folio';

export const SIDECAR_SUFFIX = '.props.yaml';

export const SIDECAR_MAX_BYTES = 256 * 1024;

const SIDECAR_KINDS: ReadonlySet<PageKind> = new Set(['board','pdf','office','base','artifact']);

export function usesSidecar(kind: PageKind): boolean { return SIDECAR_KINDS.has(kind); }

export function sidecarRelPath(rel: string): string { return `${SIDECAR_DIR}/${rel}${SIDECAR_SUFFIX}`; }

export async function readSidecarText(space: string, rel: string): Promise<string | null> {
  const row=await queryOne<{properties:string}>('SELECT c.properties FROM page_content c JOIN pages_index p ON p.id=c.page_id WHERE p.space_slug=$1 AND p.path=$2 AND NOT c.deleted',[space,rel]);

  return row?.properties || null;
}

/** A sidecar write is a content commit; `build` reads through the transaction's client. The index follows it (ADR 0025). */
export async function updateSidecarText(id: string, build: (text:string|null, db:Db)=>string|null|Promise<string|null>): Promise<{written:boolean}> {
  const result=await writePageContent('own',id,async (row,db)=>{
    const next=await build(row.properties || null, db);

    return next === null || next === row.properties ? {body:row.body,skip:true} : {body:row.body,properties:next,version:true};
  });

  return {written:result.status==='committed'};
}

export async function putSidecarText(space: string, rel: string, text: string | null): Promise<string> {
  const page=await queryOne<{id:string}>('SELECT id FROM pages_index WHERE space_slug=$1 AND path=$2',[space,rel]);

  if(!page) throw notFound('page');
  await updateSidecarText(page.id,()=>text ?? '');

  return sidecarRelPath(rel);
}

export { parseSidecar, unwrapSidecar, wrapSidecar, type SidecarData } from './sidecarText.js';

import { unwrapSidecar, wrapSidecar } from './sidecarText.js';

/**
 * The sidecar text after `edits` (writeFrontmatterKeys rules: untouched keys
 * keep their bytes, a new key is appended, a removed key loses its lines).
 * '' when nothing is left — the caller deletes the file then.
 */
export function editSidecarText(text: string | null, edits: ReadonlyMap<string, FrontmatterKeyEdit>): string {
  const current = text ?? '';
  const out = unwrapSidecar(writeFrontmatterKeys(wrapSidecar(current), edits));

  // A file left with nothing but blank lines (and no comment) has nothing to keep.
  return out.trim() === '' ? '' : out;
}

