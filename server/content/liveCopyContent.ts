import * as storage from '../storage.js';
import * as collab from '../collab.js';

/**
 * The open room's content of `entry`: a copy takes what the user sees now, not
 * the debounced save. Undefined without an open doc or table room: then
 * storage.copyPage reads the stored content, unsaved room edits included.
 */
export async function liveCopyContent(entry: storage.PageIndexEntry): Promise<string | undefined> {
  if (entry.kind === 'doc') return collab.getLiveText(entry.id);
  const table = entry.kind === 'table' ? collab.getLiveTable(entry.id) : undefined;

  return table ? storage.composeTableFile(table, entry, await storage.readCommittedBody(entry.id)) : undefined;
}
