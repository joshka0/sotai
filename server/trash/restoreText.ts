import path from 'node:path';
import type { TrashRestoreResponse, User } from '../../shared/contracts.js';
import { actorFor, requestFor } from '../authorization/identity.js';
import { applyRestoredPolicy, sourcePolicy } from '../authorization/restoredPolicy.js';
import * as authorization from '../authorization/store.js';
import { parentFor } from '../authorization/resources.js';
import { check } from '../authz/kernel.js';
import { registerFolder } from '../authorization/registration.js';
import { query, queryOne } from '../db/pool.js';
import { conflict } from '../errors.js';
import * as storage from '../storage.js';
import { restoreRows } from './restoreRows.js';
import { restoredPathMapper } from './restoreSupport.js';
import type { TrashRow } from './service.js';

const PAGE_EXTS = ['.table.md','.form.md','.excalidraw.svg','.pdf','.html','.docx','.xlsx','.pptx','.base','.md'];

export function suffixedRel(orig: string, n: number): string {
  const ext = PAGE_EXTS.find(ext=>orig.toLowerCase().endsWith(ext)) ?? '';
  const base = ext ? orig.slice(0,-ext.length) : orig;

  return `${base}-restored${n===1?'':`-${n}`}${ext}`;
}

export async function restoreTextPageItem(actor: User, row: TrashRow): Promise<TrashRestoreResponse> {
  const space = row.space_slug;

  return authorization.transaction(async () => {
    if (!(await storage.spaceExists(space))) throw conflict(`space "${space}" no longer exists — restore the space itself first`);
    const policies = sourcePolicy(row), before = new Set((await authorization.current()).nodes.map(n=>n.id));

    const taken = async (rel: string) => {
      const child = row.kind === 'folder' ? rel : rel.replace(/(?:\.excalidraw\.svg|\.table\.md|\.form\.md|\.[^/.]+)$/,'');

      return Boolean(await queryOne(`SELECT 1 FROM pages_index WHERE space_slug=$1 AND (path=$2 OR starts_with(path,$3))
        UNION ALL SELECT 1 FROM space_files WHERE space_slug=$1 AND (path=$2 OR starts_with(path,$3)) LIMIT 1`,[space,rel,child+'/'])) ||
        (await authorization.current()).nodes.some(n=>!n.deleted&&n.space===space&&(n.path===rel||n.path===child||n.path.startsWith(child+'/')));
    };

    let dest = row.orig_path, n = 1;

    while (await taken(dest)) dest = suffixedRel(row.orig_path,n++);
    const principal = await actorFor(actor), dir = path.posix.dirname(dest);
    const parent = await parentFor({space,parentPath:dir==='.'?'':dir},principal);

    if (!check((await authorization.current()).state,await requestFor(actor),{$:'Create'},await authorization.id('node',parent.id))) authorization.missing();
    const folder = row.kind === 'folder' ? await registerFolder(principal,parent.id,space,dest) : undefined;
    const mapper = restoredPathMapper(row,dest);
    const restored = await restoreRows(actor,row,space,mapper);
    await applyRestoredPolicy(principal,space,policies,before,mapper);
    await query('DELETE FROM trash_items WHERE id=$1',[row.id]);
    const id = folder ?? restored.get(row.page_id);

    if (!id) throw conflict('trash root is unavailable');

    return {restoredPath:dest,pageId:id,space,renamed:dest!==row.orig_path};
  });
}
