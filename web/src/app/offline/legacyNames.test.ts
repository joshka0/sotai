// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { installSession } from '../fk/session/unauthorized';
import { persistYDoc } from './ydocPersistence';
import { openStore } from './db';

// A disk adapter keyed by the exact name passed to y-indexeddb. It returns only
// bytes already stored under that name; it never manufactures a successful read.
const disk = vi.hoisted(() => ({ updates: new Map<string, Uint8Array>(), opened: [] as string[] }));

vi.mock('y-indexeddb', () => ({
  IndexeddbPersistence: class {
    db = {
      transaction() {
        const transaction: { oncomplete?: () => void } = {};
        queueMicrotask(() => transaction.oncomplete?.());

        return transaction;
      },
    };
    whenSynced: Promise<void>;
    _storeUpdate = () => undefined;
    constructor(name: string, doc: Y.Doc) {
      disk.opened.push(name);
      this.whenSynced = Promise.resolve().then(async () => {
        const bytes = disk.updates.get(name);

        if (bytes) Y.applyUpdate(doc, bytes);
      });
    }
    async destroy() {}
  },
  clearDocument: async (name: string) => {
    disk.updates.delete(name);
  },
  storeState: async () => {},
}));

let uninstall = () => {};

afterEach(() => {
  uninstall();
  disk.updates.clear();
  disk.opened.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function session(owner: string) {
  uninstall();
  uninstall = installSession({ instance: 'rename-test', generation: 1 }, () => {}, owner);
}

function stored(text: string): Uint8Array {
  const doc = new Y.Doc();
  doc.getText('content').insert(0, text);
  const bytes = Y.encodeStateAsUpdate(doc);
  doc.destroy();

  return bytes;
}

describe('B7: retained owner-stamped offline Yjs databases', () => {
  it('loads actual pre-rename bytes for the current owner and does not open unowned or other-owner databases', async () => {
    session('owner-a');
    vi.stubGlobal('indexedDB', {});
    const own = 'folio-y2:["owner-a","page-1"]';
    disk.updates.set(own, stored('Unsynced owner A work'));
    disk.updates.set('folio-y2:["owner-b","page-1"]', stored('Private owner B work'));
    disk.updates.set('folio-y-page-1', stored('Unowned legacy work'));
    const doc = new Y.Doc();
    const persistence = persistYDoc('page-1', doc);

    try {
      await persistence.whenLoaded;
      expect(doc.getText('content').toString()).toBe('Unsynced owner A work');
      expect(disk.opened).toEqual([own]);
    } finally {
      await persistence.clear();
      doc.destroy();
    }
  });

  it('refuses an explicit different owner before it opens storage', async () => {
    session('owner-a');
    vi.stubGlobal('indexedDB', {});
    const doc = new Y.Doc();

    try {
      expect(() => persistYDoc('page-1', doc, 'owner-b')).toThrow();
      expect(disk.opened).toEqual([]);
    } finally {
      doc.destroy();
    }
  });

  it('does not adopt an unowned database when the current owner has no stored updates', async () => {
    session('owner-b');
    vi.stubGlobal('indexedDB', {});
    disk.updates.set('folio-y-page-1', stored('Unowned legacy work'));
    disk.updates.set('folio-y2:["owner-a","page-1"]', stored('Private owner A work'));
    const doc = new Y.Doc();
    const persistence = persistYDoc('page-1', doc);

    try {
      await persistence.whenLoaded;
      expect(doc.getText('content').toString()).toBe('');
      expect(disk.opened).toEqual(['folio-y2:["owner-b","page-1"]']);
    } finally {
      await persistence.clear();
      doc.destroy();
    }
  });
});

it('K7: offline metadata still opens folio-offline', async () => {
  const names: string[] = [];
  vi.stubGlobal('indexedDB', {
    open(name: string) {
      names.push(name);
      const request: { onerror?: () => void; error: Error } = { error: new Error('unavailable') };
      queueMicrotask(() => request.onerror?.());

      return request;
    },
  });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  await openStore<{ id: string }>('pages', (page) => page.id).getAll();
  expect(names.length).toBeGreaterThan(0);
  expect(new Set(names)).toEqual(new Set(['folio-offline']));
});
