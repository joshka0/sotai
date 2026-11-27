import { writeFrontmatterKeys } from '../frontmatter.js';
import type { SavedPageMeta } from '../../shared/contracts.js';
import { requireEntry, replaceFirstH1, toPageMeta } from '../storage.js';
import { savedMeta } from './savedPage.js';
import { badRequest } from '../errors.js';
import * as content from './pageContent.js';

/** Rename from the locked document history and commit its new snapshot. */
export async function renameDocDirect(id: string, title: string): Promise<SavedPageMeta> {
  const { editDocBodyWith } = await import('../collab.js');

  return editDocBodyWith(content.callerWriteScope(), id, (body) => replaceFirstH1(body, title));
}

/** Change only the locked table head; preserve concurrent rows and prose. */
export async function renameTableFile(id: string, title: string): Promise<SavedPageMeta> {
  const { updateTableDoc } = await import('./derivedWrites.js');

  return (await updateTableDoc(id, (doc) => ({ doc: { ...doc, head: replaceFirstH1(doc.head, title) } }))).meta;
}

/** A form title is frontmatter; preserve the rest of the locked body. */
export async function renameFormDirect(id: string, title: string): Promise<SavedPageMeta> {
  const entry = await requireEntry(id);

  if (entry.kind !== 'form') throw badRequest('page is not a form');

  const result = await content.writePageContent(content.callerWriteScope(), id, (row) => {
    return { body: writeFrontmatterKeys(row.body, new Map([['title', { set: title.trim() }]])), version: true };
  });

  return savedMeta(id, toPageMeta(entry));
}
