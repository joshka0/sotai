// @vitest-environment jsdom
/**
 * EF01, closing session, "Without IndexedDB (in-memory persistence), the same sequences hold".
 * jsdom has no IndexedDB, so the real in-tab persistence and the real unsynced list run unfaked.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { WebsocketProvider } from 'y-websocket';

async function load() {
  const [collab, dirty, persist, session] = await Promise.all([
    import('./collabOffline'),
    import('./offline/dirtyDocs'),
    import('./offline/ydocPersistence'),
    import('./fk/session/unauthorized'),
  ]);

  return { collab, dirty, persist, session };
}

const modules = await load();

describe('closing session without IndexedDB', () => {
  beforeEach(async () => {
    const { session, dirty } = modules;
    session.installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
    dirty.resetDirtyDocsForTests();
  });

  it('EF01 Session close: an edit that lands while the in-memory copy is cleared is stored again and the page is listed', async () => {
    const { collab, dirty, persist } = modules;
    const doc = new Y.Doc();
    doc.getText('content').insert(0, 'draft');
    const provider = { wsconnected: true, synced: true, connect: () => undefined, on: () => undefined, off: () => undefined };
    const ack = { isConfirmed: () => true, pendingSince: () => null, subscribe: () => () => undefined, whenConfirmed: async () => true, probe: () => undefined, dispose: () => undefined };
    const session = collab.attachOfflineSession({ pageId: 'page-memory-1', kind: 'doc', doc, provider: provider as unknown as WebsocketProvider, getSpace: () => 'eng', ack });
    await session.ready;

    // The room closes, then the next cleanup of the same task commits one more edit.
    session.dispose();
    doc.getText('content').insert(doc.getText('content').length, ' + last keystrokes');
    await collab.waitForOfflineSessionClosures();
    await dirty.waitForDirtyDocWrites();

    const snapshot = persist.volatileDocumentSnapshots().get('page-memory-1');
    expect(snapshot).toBeDefined();
    const stored = new Y.Doc();
    Y.applyUpdate(stored, snapshot!);
    expect(stored.getText('content').toString()).toBe('draft + last keystrokes');
    expect(dirty.isDocDirty('page-memory-1')).toBe(true);
  });
});
