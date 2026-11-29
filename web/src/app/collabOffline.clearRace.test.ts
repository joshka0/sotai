// @vitest-environment jsdom
/**
 * Reproduction of the clear-on-close race (EF01, docs/state-machines/EF01-failures.md).
 *
 * BoardCanvas.tsx closes the room in one effect cleanup (`openBoardRoom` -> `dispose`) and then flushes
 * its throttled element writer in the next one. The flushed edit lands in the document while the session
 * is already deleting the on-disk copy. The disk is the real `persistYDoc` over a fake y-indexeddb whose
 * database delete the test holds open.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { WebsocketProvider } from 'y-websocket';
import type { ExcalidrawElement } from '@excalidraw/excalidraw/element/types';
import { installSession } from './fk/session/unauthorized';

const idb = vi.hoisted(() => ({
  /** The fake database: updates per database name. A delete removes the entry once `holdDelete` is released. */
  databases: new Map<string, Uint8Array[]>(),
  holdDelete: null as Promise<void> | null,
}));

vi.mock('./offline/db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./offline/db')>()),
  hasIndexedDb: () => true,
}));

vi.mock('y-indexeddb', async () => {
  const Y = await import('yjs');

  class FakeIndexeddbPersistence {
    db: { transaction: () => unknown; close: () => void } | null = {
      close: () => {},
      transaction: () => {
        const transaction = {
          oncomplete: null as (() => void) | null,
          abort: () => undefined,
          objectStore: () => ({
            add: (snapshot: Uint8Array) => {
              idb.databases.get(this.name)?.push(snapshot);
            },
          }),
        };

        queueMicrotask(() => transaction.oncomplete?.());

        return transaction;
      },
    };
    whenSynced: Promise<this>;
    _storeUpdate: (update: Uint8Array, origin: unknown) => void;
    _storeTimeoutId: ReturnType<typeof setTimeout> | null = null;
    constructor(
      public name: string,
      public doc: InstanceType<typeof Y.Doc>,
    ) {
      const stored = idb.databases.get(name) ?? [];

      for (const update of stored) Y.applyUpdate(doc, update, this);
      idb.databases.set(name, [...stored, Y.encodeStateAsUpdate(doc)]);
      this._storeUpdate = (update, origin) => {
        if (origin !== this) idb.databases.get(name)?.push(update);
      };

      doc.on('update', this._storeUpdate);
      this.whenSynced = Promise.resolve(this);
    }
    async destroy() {
      this.db = null;
      this.doc.off('update', this._storeUpdate);
    }
  }

  return {
    IndexeddbPersistence: FakeIndexeddbPersistence,
    storeState: async () => undefined,
    clearDocument: async (name: string) => {
      await idb.holdDelete;
      idb.databases.delete(name);
    },
  };
});

const { attachOfflineSession, waitForOfflineSessionClosures } = await import('./collabOffline');

const { createThrottledElementsWriter, boardRoots } = await import('../diagrams/boardYdoc');

const { isDocDirty, resetDirtyDocsForTests } = await import('./offline/dirtyDocs');

const { waitForDirtyDocWrites } = await import('./offline/dirtyDocs');

const { yPersistName } = await import('./offline/ydocPersistence');

class FakeProvider {
  wsconnected = true;
  synced = true;
  private handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  connect = vi.fn();
  on(event: string, handler: (...args: unknown[]) => void) {
    const set = this.handlers.get(event) ?? new Set();
    set.add(handler);
    this.handlers.set(event, set);
  }
  off(event: string, handler: (...args: unknown[]) => void) {
    this.handlers.get(event)?.delete(handler);
  }
}

function element(version: number): ExcalidrawElement {
  return {
    id: 'stroke',
    type: 'rectangle',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    version,
    versionNonce: version,
    index: 'a0',
    isDeleted: false,
  } as unknown as ExcalidrawElement;
}

beforeEach(() => {
  installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
  resetDirtyDocsForTests();
  idb.databases.clear();
  idb.holdDelete = null;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a board closed while its server copy is confirmed', () => {
  it('keeps an element write that the teardown flushes after the room closed', async () => {
    const doc = new Y.Doc();
    const provider = new FakeProvider();
    const confirmed = { value: false };
    const listeners = new Set<() => void>();

    const ack = {
      isConfirmed: () => confirmed.value,
      pendingSince: () => (confirmed.value ? null : 0),
      subscribe: (listener: () => void) => {
        listeners.add(listener);

        return () => listeners.delete(listener);
      },
      whenConfirmed: async () => confirmed.value,
      probe: () => undefined,
      dispose: () => undefined,
    };

    const session = attachOfflineSession({
      pageId: 'board-1',
      kind: 'board',
      doc,
      provider: provider as unknown as WebsocketProvider,
      getSpace: () => 'eng',
      ack,
    });

    await session.ready;
    const { elements } = boardRoots(doc);
    const writer = createThrottledElementsWriter(doc, elements, 250);

    writer.write([element(1)]); // commits at once
    confirmed.value = true; // the server has everything written so far

    for (const listener of listeners) listener();
    writer.write([element(2)]); // within the throttle window: stays pending in the writer

    let release!: () => void;
    idb.holdDelete = new Promise<void>((resolve) => {
      release = resolve;
    });
    // The two effect cleanups of BoardCanvas, in their order: the room closes, then the writer flushes.
    session.dispose();
    writer.flush();
    release();
    await waitForOfflineSessionClosures();
    await waitForDirtyDocWrites();

    const disk = idb.databases.get(yPersistName('board-1'));
    const onDisk = new Y.Doc();

    for (const update of disk ?? []) Y.applyUpdate(onDisk, update);
    const stored = onDisk.getMap('elements').get('stroke') as ExcalidrawElement | undefined;
    // The edit is on disk and listed as unsynced, so the sync engine delivers it.
    expect(stored?.version).toBe(2);
    expect(isDocDirty('board-1')).toBe(true);
  });
});
