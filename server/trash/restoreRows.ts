import { ulid } from 'ulidx';
import path from 'node:path';
import type { User } from '../../shared/contracts.js';
import * as authorization from '../authorization/store.js';
import { actorFor } from '../authorization/identity.js';
import { parentFor } from '../authorization/resources.js';
import { query } from '../db/pool.js';
import { conflict } from '../errors.js';
import { restoreContentRow, deleteContentRow } from '../content/pageContent.js';
import type { TrashRow } from './service.js';

export async function restoreRows(actor: User, row: TrashRow, space: string, mapPath: (old: string) => string | undefined): Promise<Map<string,string>> {
  const rows = await query<{page_id:string;path:string;body:string;rev:string;ydoc:Buffer|null;ydoc_ahead:boolean;blob_sha256:string|null;artifact_sha256:string|null;properties:string}>(
    'SELECT page_id,path,body,rev,ydoc,ydoc_ahead,blob_sha256,artifact_sha256,properties FROM page_content WHERE trash_id=$1 AND deleted ORDER BY length(path),path FOR UPDATE',[row.id]);

  const principal = await actorFor(actor);
  const ids = new Map<string,string>();

  for (const saved of rows) {
    const metadata = row.payload?.pages?.find(p=>p.id===saved.page_id);

    if (!metadata) throw conflict('trash page metadata is unavailable');
    const rel = mapPath(saved.path);

    if (rel === undefined) throw conflict('trash page is outside the restored subtree');
    const dir = path.posix.dirname(rel);
    const parent = await parentFor({space,parentPath:dir==='.'?'':dir},principal);
    const nat = await authorization.fresh('node'), id = ulid();
    await authorization.apply(principal,{$:'CreatePage',parent:await authorization.id('node',parent.id)});
    await authorization.bind('node',id,nat);
    await authorization.saveNode({id,parent:parent.id,type:'page',space,path:rel,name:metadata.title,deleted:false});
    await restoreContentRow(authorization.transactionDb(),{pageId:id,space,path:rel,title:metadata.title,kind:metadata.kind,body:saved.body,ydoc:saved.ydoc,ydocAhead:saved.ydoc_ahead,rev:Number(saved.rev)+1,blobSha256:saved.blob_sha256,artifactSha256:saved.artifact_sha256,properties:saved.properties,metadata});
    // A restore gives the page a new id: its comment threads follow it (ADR 0017).
    await query('UPDATE page_comment_threads SET page_id=$2 WHERE page_id=$1',[saved.page_id,id]);
    // Its task assignment notices follow it too (ADR 0018).
    await query('UPDATE notifications SET task_page_id=$2 WHERE task_page_id=$1',[saved.page_id,id]);
    // ADR 0045, 2026-11-14: history follows every restored page to its new id.
    await query('UPDATE page_versions SET page_id=$2 WHERE page_id=$1', [saved.page_id, id]);
    await deleteContentRow(authorization.transactionDb(),saved.page_id);
    ids.set(saved.page_id,id);
  }

  for (const policy of row.payload?.policy ?? []) {
    if (policy.type !== 'folder') continue;
    const rel = mapPath(policy.path);

    if (rel !== undefined) await parentFor({space,parentPath:rel},principal);
  }

  const files = await query<{path:string;size:string;mtime:Date;sha256:string}>('SELECT path,size,mtime,sha256 FROM trash_files WHERE trash_id=$1 FOR UPDATE',[row.id]);

  for (const file of files) {
    const rel = mapPath(file.path);

    if (rel === undefined) throw conflict('trash file is outside the restored subtree');
    await query('INSERT INTO space_files(space_slug,path,size,mtime,sha256) VALUES($1,$2,$3,$4,$5)',[space,rel,file.size,file.mtime,file.sha256]);
  }

  // Pages and files came back: links that name them resolve again (ADR 0025 R3).
  authorization.noteSpaceChange(space);

  return ids;
}
