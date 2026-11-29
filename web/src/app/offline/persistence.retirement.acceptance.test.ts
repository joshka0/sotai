import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import { installSession } from '../fk/session/unauthorized';
import * as Y from 'yjs';

const disk = vi.hoisted(() => ({ failClose: true, snapshots: [] as Uint8Array[], clears: 0, closes: 0 }));

function database() {
  return {
    objectStoreNames: { contains: () => true },
    close: () => {
      disk.closes++;
    },
    transaction: () => {
      const callbacks: { oncomplete: (() => void) | null } = { oncomplete: null };

      const tx = Object.assign(callbacks, {
        objectStore: () => ({
          add: (snapshot: Uint8Array) => {
            disk.snapshots.push(snapshot);
          },
        }),
      });

      queueMicrotask(() => tx.oncomplete?.());

      return tx;
    },
  };
}

vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: class {
    db: ReturnType<typeof database> | null = database();
    synced = true;
    whenSynced = Promise.resolve(this);
    _storeTimeoutId = null;
    _storeUpdate = () => {};
    on() {}
    off() {}
    constructor(_name: string, _doc: Y.Doc) {}
    async destroy() {
      if (disk.failClose) throw new Error('database close failed');
      this.db = null;
    }
  },
  clearDocument: async () => {
    disk.clears++;
  },
  storeState: async () => {},
}));

const { persistYDoc, volatileDocumentSnapshots, waitForPersistenceClosures } = await import('./ydocPersistence');

beforeEach(() => {
  installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test('S3A2-122/124/137 failed persistence close retains the exact Yjs edit until retry confirms disk and close', async () => {
  disk.failClose = true;
  disk.snapshots = [];
  disk.clears = 0;
  disk.closes = 0;
  vi.stubGlobal('indexedDB', {
    open: () => {
      const callbacks: { onsuccess: (() => void) | null } = { onsuccess: null };
      const opening = Object.assign(callbacks, { result: database() });
      queueMicrotask(() => opening.onsuccess?.());

      return opening;
    },
  });
  const doc = new Y.Doc();
  const persistence = persistYDoc('retained-page', doc);
  doc.getText('content').insert(0, 'retained exact edit');
  await expect(persistence.destroy()).rejects.toThrow('database close failed');
  await expect(waitForPersistenceClosures()).rejects.toThrow('database close failed');
  const retained = volatileDocumentSnapshots().get('retained-page');
  expect(retained).toBeInstanceOf(Uint8Array);
  const copy = new Y.Doc();
  Y.applyUpdate(copy, retained!);
  expect(copy.getText('content').toString()).toBe('retained exact edit');
  expect(doc.isDestroyed).toBe(false);
  expect(disk.clears).toBe(0);
  disk.failClose = false;
  await waitForPersistenceClosures(true);
  expect(volatileDocumentSnapshots().has('retained-page')).toBe(false);
  const stored = new Y.Doc();

  for (const snapshot of disk.snapshots) Y.applyUpdate(stored, snapshot);
  expect(stored.getText('content').toString()).toBe('retained exact edit');
  expect(disk.clears).toBe(0);
  expect(disk.closes).toBe(1);
  doc.destroy();
  copy.destroy();
  stored.destroy();
});
