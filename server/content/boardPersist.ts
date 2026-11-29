/**
 * A board scene write that reaches the live room only after its own COMMIT,
 * the board counterpart of writeTableInTransaction (tablePersist.ts). The
 * scene is applied to a merge of the locked snapshot and the room's state,
 * body and snapshot commit together with their own version, and
 * writePageContent publishes the snapshot into the room after the COMMIT. An
 * assistant tool call writes a live board this way (db/runWrites.ts): a write
 * whose COMMIT is refused after its run was aborted leaves no trace in the
 * room for a later room save to persist.
 */
import * as Y from 'yjs';
import * as storage from '../storage.js';
import { renderSceneSvg, type ExcalidrawScene } from '../confluenceWhiteboard.js';
import { applyAgentBoardScene, BOARD_EDIT_ORIGIN, boardRoots, boardSceneFromYDoc, type BoardEntry } from '../collab.js';
import * as content from './pageContent.js';
import { yEngineFor } from './yjsEngine.js';

export async function writeBoardSceneCommitted(id: string, entry: BoardEntry, ydoc: Y.Doc, scene: ExcalidrawScene): Promise<void> {
  const roomUpdate = yEngineFor(ydoc).encodeStateAsUpdate(ydoc);

  const result = await content.writePageContent(
    content.callerWriteScope(),
    id,
    (row) => {
      const merged = new Y.Doc();

      try {
        const E = yEngineFor(merged);

        if (row.ydoc) E.applyUpdate(merged, row.ydoc);
        E.applyUpdate(merged, roomUpdate);
        merged.transact(() => applyAgentBoardScene(boardRoots(merged), scene), BOARD_EDIT_ORIGIN);
        const { title, icon, order } = storage.splitBoardHeader(row.body);
        const body = storage.withBoardHeader(renderSceneSvg(boardSceneFromYDoc(merged)), entry.id, order, title, icon);

        return { body, ydoc: E.encodeStateAsUpdate(merged), version: true };
      } finally {
        merged.destroy();
      }
    },
    // A tool's scene write waits for the board's index (writer inventory).
    { collabFlush: true, index: 'wait' },
  );

  if (result.status !== 'committed') throw new Error(`[collab] editBoardScene: the explicit content commit for page ${id} failed`);
}
