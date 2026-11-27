/**
 * A flushed doc room merged into the committed row (rule 2): the room's Yjs state
 * is applied on top of the committed snapshot, and the merged text becomes the
 * body with the committed front matter kept (rule 19).
 */
import * as Y from 'yjs';
import { mergeFrontmatter } from '../frontmatter.js';
import * as storage from '../storage.js';
import type { PageContentRow } from './pageContent.js';
import { stripCarriageReturns } from './roomText.js';
import { yEngineFor } from './yjsEngine.js';

export function mergeRoomIntoRow(row: PageContentRow, room: Y.Doc): { body: string; ydoc: Uint8Array } {
  const merged = new Y.Doc();

  try {
    if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
    yEngineFor(merged).applyUpdate(merged, yEngineFor(room).encodeStateAsUpdate(room));
    stripCarriageReturns(merged.getText('content'));
    const body = mergeFrontmatter(row.body, storage.currentSotaiKeys(row.body), merged.getText('content').toString());

    return { body, ydoc: yEngineFor(merged).encodeStateAsUpdate(merged) };
  } finally {
    merged.destroy();
  }
}
