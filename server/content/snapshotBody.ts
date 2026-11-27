/**
 * The whole-file body that a page's stored Yjs snapshot holds. A row whose `ydoc_ahead` is set has room edits in its
 * snapshot that its body lacks (roomSnapshot.storeUnsavedRoom): a reader that takes the page's content with its
 * room closed (a copy) builds the body from the snapshot, the way the room save would.
 */
import * as Y from 'yjs';
import type { PageIndexEntry } from '../storage.js';
import { currentSotaiKeys, composeTableFile, splitBoardHeader, withBoardHeader } from '../storage.js';
import { mergeFrontmatter } from '../frontmatter.js';
import { renderSceneSvg } from '../confluenceWhiteboard.js';
import { boardSceneFromYDoc, boardSceneHasFileContent, tableDocFromYDoc, withSerializableProse } from '../collab.js';
import { stripCarriageReturns } from './roomText.js';

export function snapshotBody(entry: Pick<PageIndexEntry, 'id' | 'kind' | 'explicitOrder' | 'icon'>, body: string, snapshot: Uint8Array): string {
  if (entry.kind !== 'doc' && entry.kind !== 'board' && entry.kind !== 'table') return body;
  const doc = new Y.Doc();

  try {
    Y.applyUpdate(doc, snapshot);

    if (entry.kind === 'doc') {
      stripCarriageReturns(doc.getText('content'));

      return mergeFrontmatter(body, currentSotaiKeys(body), doc.getText('content').toString());
    }

    if (entry.kind === 'board') {
      // A scene the stored file already holds keeps that file, as the room save does: the renderer does not draw
      // every element kind (a freehand stroke), so a new preview could lose one.
      const scene = boardSceneFromYDoc(doc);

      if (boardSceneHasFileContent(scene, body)) return body;
      const { title, icon, order } = splitBoardHeader(body);

      return withBoardHeader(renderSceneSvg(scene), entry.id, order, title, icon);
    }

    return composeTableFile(withSerializableProse(tableDocFromYDoc(doc)), entry, body);
  } finally {
    doc.destroy();
  }
}
