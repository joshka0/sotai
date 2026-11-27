import { randomUUID } from 'node:crypto';
import { query } from '../db/pool.js';
import { noteSpaceChange, transactionDb } from '../authorization/store.js';
import { markPageDeleted } from '../content/pageContent.js';
import type { PageIndexEntry, TrashPagePayload } from '../storage.js';

/** Caller holds the authorization transaction for the entire subtree. */
export async function trashRows(input: {
  space: string; pageId: string; kind: string; path: string; title: string;
  userId: string | null; pages: PageIndexEntry[]; filePrefix: string; payload: TrashPagePayload;
}): Promise<void> {
  const id = randomUUID();
  const payload = { ...input.payload, pages: input.pages };
  await query(`INSERT INTO trash_items(id,space_slug,page_id,kind,orig_path,title,deleted_by,trash_path,children_count,payload)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
  [id,input.space,input.pageId,input.kind,input.path,input.title,input.userId,`${id}/${input.path}`,input.pages.filter(p=>p.id!==input.pageId).length,payload]);

  for (const page of input.pages) {
    await markPageDeleted(transactionDb(),page.id,`${id}/${page.relPath}`);
    await query('UPDATE page_content SET trash_id=$2 WHERE page_id=$1',[page.id,id]);
  }

  await query(`INSERT INTO trash_files(trash_id,path,size,mtime,sha256)
    SELECT $1,path,size,mtime,sha256 FROM space_files WHERE space_slug=$2 AND starts_with(path,$3) FOR UPDATE`,[id,input.space,input.filePrefix]);
  await query('DELETE FROM space_files WHERE space_slug=$1 AND starts_with(path,$2)',[input.space,input.filePrefix]);
  await query('DELETE FROM pages_index WHERE id=ANY($1::text[])',[input.pages.map(p=>p.id)]);
  noteSpaceChange(input.space);
}
