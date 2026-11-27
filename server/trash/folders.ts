import type { Node } from '../authorization/store.js';
import { transaction } from '../authorization/store.js';
import * as storage from '../storage.js';
import { trashRows } from './storeRows.js';

export async function trashFolder(node: Node, userId: string, authority: storage.TrashAuthority): Promise<void> {
  await transaction(async () => {
    const pages = (await storage.listEntries(node.space!)).filter(p=>p.relPath.startsWith(node.path+'/'));
    await trashRows({space:node.space!,pageId:node.id,kind:'folder',path:node.path,title:node.name,userId,pages,filePrefix:node.path+'/',payload:{v:1,...authority}});
  });
}
