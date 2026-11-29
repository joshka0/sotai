import * as Y from 'yjs';
import { QueryClient } from '@tanstack/react-query';
import { persistYDoc, readPersistedState } from '../../web/src/app/offline/ydocPersistence';
import { dirtyDocsReady, isDocDirty, markDocDirty, waitForDirtyDocWrites } from '../../web/src/app/offline/dirtyDocs';
import { requestSync, startSyncEngine } from '../../web/src/app/offline/syncEngine';
import { installSession } from '../../web/src/app/fk/session/unauthorized';

/** The signed-in user the fixture servers expect: persisted copies, dirty records and collab URLs are owned by it. */
export const FIXTURE_USER = 'original';

installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, FIXTURE_USER);

export async function reproduce(initial: number[]) {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, new Uint8Array(initial));
  const persistence = persistYDoc('p1', doc);
  await persistence.whenLoaded;
  doc.getText('content').delete(0, 2);
  await persistence.destroy();
  doc.destroy();
  await dirtyDocsReady();
  markDocDirty('p1', 'doc', 'example');
  await waitForDirtyDocWrites();
  const stop = startSyncEngine(new QueryClient());

  try {
    await requestSync();
    const dirty = isDocDirty('p1');
    const stored = await readPersistedState('p1');
    const restored = new Y.Doc();

    try {
      if (stored) Y.applyUpdate(restored, stored);

      return { dirty, retained: stored !== null, localText: restored.getText('content').toString() };
    } finally { restored.destroy(); }
  } finally { await stop(); }
}
