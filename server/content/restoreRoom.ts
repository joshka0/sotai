/**
 * Whole-body version restores that reach a live room (F15): docs, boards and
 * tables. The committed body is the historical file text; the snapshot follows
 * it, and the live room receives the same replace after COMMIT.
 */
import * as Y from 'yjs';
import { isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import { decodeScenePayload, extractScenePayload } from '../confluenceWhiteboard.js';
import type { ExcalidrawScene } from '../confluenceWhiteboard.js';
import * as storage from '../storage.js';
import { applyTableReplace, BOARD_SEED_ORIGIN, boardRoots, resetBoardYDoc, TABLE_SEED_ORIGIN, withSceneIds } from '../collab.js';
import * as content from './pageContent.js';
import { yEngineFor } from './yjsEngine.js';
import { normalizeEol } from './roomText.js';
import { badRequest } from '../errors.js';

/**
 * A version restore for a doc (rules 6, 8, 13, 19; finding 15): one locked
 * transition to the WHOLE requested file text, frontmatter included, with an
 * explicit version even when the body does not change. The locked snapshot
 * keeps its tombstones (rule 8) and a live room receives the same diff after
 * the commit.
 */
export async function restoreDocBody(scope: content.WriteScope, id: string, whole: string): Promise<void> {
  const markdown = normalizeEol(storage.splitStoredFile(whole).body);
  let committed: Uint8Array | undefined;
  await content.writePageContent(scope, id, (row) => {
    const merged = new Y.Doc();

    try {
      if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
      const ytext = merged.getText('content');
      ytext.delete(0, ytext.length);
      ytext.insert(0, markdown);
      committed = yEngineFor(merged).encodeStateAsUpdate(merged);

      return { body: whole, ydoc: committed, version: true };
    } finally {
      merged.destroy();
    }
  });
  // F15: the restored version's frontmatter decides title, order, status, icon,
  // cover and the own properties; the index writer follows the committed row.
}

/**
 * A version restore for a board (rules 2, 6, 8, 13, 16; findings 15 and 16): the
 * whole requested `.excalidraw.svg` text commits with a snapshot reset to its
 * scene, also when that scene is empty (every live element is tombstoned, never
 * removed). A live room receives the same replace.
 */
export async function restoreBoardBody(scope: content.WriteScope, id: string, whole: string, properties?: string): Promise<void> {
  const payload = extractScenePayload(whole);

  // A blank board's starter svg carries no scene payload: restoring that version
  // is a valid empty scene, not an error (finding 16).
  const scene: ExcalidrawScene = payload
    ? withSceneIds(decodeScenePayload(payload))
    : { type: 'excalidraw', version: 2, source: 'sotai-board', elements: [], appState: {}, files: {} };

  await content.writePageContent(scope, id, (row) => {
    const merged = new Y.Doc();

    try {
      if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
      const roots = boardRoots(merged);
      merged.transact(() => resetBoardYDoc(roots, scene), BOARD_SEED_ORIGIN);
      const snapshot = yEngineFor(merged).encodeStateAsUpdate(merged);

      return { body: whole, properties, ydoc: snapshot, version: true };
    } finally {
      merged.destroy();
    }
  });
}

/**
 * F15: a table version restore is the WHOLE requested file text, own
 * properties and page metadata included. A live room takes the replace in one
 * Yjs transaction; the committed body is the historical text and the snapshot
 * follows its table. The index is rebuilt from the restored row.
 */
export async function restoreTableBody(scope: content.WriteScope, id: string, whole: string): Promise<void> {
  const parsed = parseTableFile(whole);

  if (isTableParseError(parsed)) throw badRequest(`revision is not a valid data table file: ${parsed.message}`);
  await content.writePageContent(scope, id, (row) => {
    const merged = new Y.Doc();

    try {
      if (row.ydoc) yEngineFor(merged).applyUpdate(merged, row.ydoc);
      const E = yEngineFor(merged);
      merged.transact(() => applyTableReplace(E, merged, parsed), TABLE_SEED_ORIGIN);
      const snapshot = E.encodeStateAsUpdate(merged);

      return { body: whole, ydoc: snapshot, version: true };
    } finally {
      merged.destroy();
    }
  });
}
