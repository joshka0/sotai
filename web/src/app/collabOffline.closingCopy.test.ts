// @vitest-environment jsdom
/**
 * EF01, "Failure list for the closing session" (docs/state-machines/EF01-failures.md).
 *
 * Written from that list, not from the implementation's own tests. Every test drives the real session
 * (`attachOfflineSession` -> `dispose`), the real flush actor, the real `persistYDoc` and the real
 * unsynced-pages list. Only the y-indexeddb database is a fake, and its delete can be held open or made to fail.
 * The unsynced list keeps its real code over a small key-value store that can hold or fail a delete.
 *
 * Each test names the failure-list line it protects. The board's throttled-writer repro lives in
 * collabOffline.clearRace.test.ts and is not repeated here.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import type { WebsocketProvider } from 'y-websocket';
import type { DirtyDoc } from './offline/dirtyDocs';

const idb = vi.hoisted(() => ({
  /** The fake databases: stored updates per database name. A delete removes the entry. */
  databases: new Map<string, Uint8Array[]>(),
  /** Every connection that was opened, in order. `db === null` means it was closed. */
  instances: [] as { name: string; db: unknown }[],
  deleteCalls: 0,
  deleteGate: null as Promise<void> | null,
  deleteFailure: null as Error | null,
  storeFailure: null as Error | null,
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
          objectStore: () => ({ add: (snapshot: Uint8Array) => { idb.databases.get(this.name)?.push(snapshot); } }),
        };

        queueMicrotask(() => transaction.oncomplete?.());

        return transaction;
      },
    };
    whenSynced: Promise<this>;
    _storeUpdate: (update: Uint8Array, origin: unknown) => void;
    _storeTimeoutId: ReturnType<typeof setTimeout> | null = null;
    constructor(public name: string, public doc: InstanceType<typeof Y.Doc>) {
      const stored = idb.databases.get(name) ?? [];

      for (const update of stored) Y.applyUpdate(doc, update, this);
      idb.databases.set(name, [...stored, Y.encodeStateAsUpdate(doc)]);
      this._storeUpdate = (update, origin) => {
        if (origin !== this) idb.databases.get(name)?.push(update);
      };

      doc.on('update', this._storeUpdate);
      this.whenSynced = Promise.resolve(this);
      idb.instances.push(this);
    }
    async destroy() {
      this.db = null;
      this.doc.off('update', this._storeUpdate);
    }
  }

  return {
    IndexeddbPersistence: FakeIndexeddbPersistence,
    storeState: async () => { if (idb.storeFailure) throw idb.storeFailure; },
    clearDocument: async (name: string) => {
      idb.deleteCalls += 1;
      await idb.deleteGate;

      if (idb.deleteFailure) {
        const failure = idb.deleteFailure;
        idb.deleteFailure = null;
        throw failure;
      }

      idb.databases.delete(name);
    },
  };
});

/** Imports every module afresh: a closure that never succeeds (a failed rewrite) must not leak into the next test. */
async function load() {
  vi.resetModules();

  const [collab, dirty, persist, session, offline, ownership, idbModule] = await Promise.all([
    import('./collabOffline'),
    import('./offline/dirtyDocs'),
    import('./offline/ydocPersistence'),
    import('./fk/session/unauthorized'),
    import('./offline'),
    import('./offline/ownership'),
    import('y-indexeddb'),
  ]);

  return { collab, dirty, persist, session, offline, ownership, idbModule };
}

type World = Awaited<ReturnType<typeof load>>;

class FakeProvider {
  constructor(public wsconnected: boolean, public synced: boolean) {}
  connect = vi.fn();
  on() {}
  off() {}
}

/** A key-value store behind the real unsynced list, whose delete can be held open or made to fail. */
function dirtyStore(ownership: World['ownership']) {
  const rows = new Map<string, DirtyDoc>();
  const control = { deleteGate: null as Promise<void> | null, deleteFailure: null as Error | null, deleteCalls: 0 };

  const store = {
    getAll: async () => [...rows.values()],
    put: async (doc: DirtyDoc) => { rows.set(ownership.ownerKey(doc.ownerId, doc.pageId), doc); },
    delete: async (key: string) => {
      control.deleteCalls += 1;
      await control.deleteGate;

      if (control.deleteFailure) {
        const failure = control.deleteFailure;
        control.deleteFailure = null;
        throw failure;
      }

      rows.delete(key);
    },
  };

  return { rows, control, store };
}

function hold(set: (gate: Promise<void> | null) => void): () => void {
  let release!: () => void;
  set(new Promise<void>((resolve) => { release = resolve; }));

  return () => { set(null); release(); };
}

const holdDiskDelete = () => hold((gate) => { idb.deleteGate = gate; });

interface Opened { doc: Y.Doc; session: ReturnType<World['collab']['attachOfflineSession']> }

/** A session on a page that holds the text `draft`. `confirmed` means connected, synced and acknowledged by the server. */
async function openSession(world: World, pageId: string, confirmed: boolean): Promise<Opened> {
  const doc = new Y.Doc();
  doc.getText('content').insert(0, 'draft');

  const ack = {
    isConfirmed: () => confirmed,
    pendingSince: () => (confirmed ? null : 0),
    subscribe: () => () => undefined,
    whenConfirmed: async () => confirmed,
    probe: () => undefined,
    dispose: () => undefined,
  };

  const provider = new FakeProvider(confirmed, confirmed);

  const session = world.collab.attachOfflineSession({
    pageId, kind: 'doc', doc, provider: provider as unknown as WebsocketProvider, getSpace: () => 'eng', ack,
  });

  await session.ready;

  return { doc, session };
}

const type = (doc: Y.Doc, text: string, origin?: unknown) => doc.transact(() => doc.getText('content').insert(doc.getText('content').length, text), origin);

const diskExists = (world: World, pageId: string) => idb.databases.has(world.persist.yPersistName(pageId));

function diskText(world: World, pageId: string): string {
  const copy = new Y.Doc();

  for (const update of idb.databases.get(world.persist.yPersistName(pageId)) ?? []) Y.applyUpdate(copy, update);

  return copy.getText('content').toString();
}

const connectionsTo = (world: World, pageId: string) => idb.instances.filter((instance) => instance.name === world.persist.yPersistName(pageId));

const clearStarted = () => vi.waitFor(() => expect(idb.deleteCalls).toBeGreaterThanOrEqual(1));

const settleEverything = async (world: World) => {
  await world.collab.waitForOfflineSessionClosures();
  await world.dirty.waitForDirtyDocWrites();
};

let world: World;

let unsynced: ReturnType<typeof dirtyStore>;

beforeEach(async () => {
  idb.databases.clear();
  idb.instances.length = 0;
  idb.deleteCalls = 0;
  idb.deleteGate = null;
  idb.deleteFailure = null;
  idb.storeFailure = null;
  world = await load();
  world.session.installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
  unsynced = dirtyStore(world.ownership);
  world.dirty.resetDirtyDocsForTests(unsynced.store);
});

const editorBindingOrigin = { name: 'y-sync binding config' };

describe('closing session: an edit that lands while the copy is deleted', () => {
  it.each([
    ['a confirmed session, edit with no origin (board writer, title repair)', true, undefined],
    ['a confirmed session, edit typed through the editor binding (its config is the origin)', true, editorBindingOrigin],
    ['a page that was only looked at', false, undefined],
  ])('EF01 Session close: %s is stored again before the page is unlisted, and the reopened copy is released but kept', async (_name, confirmed, origin) => {
    const { doc, session } = await openSession(world, 'page-eng-handbook', confirmed);
    const release = holdDiskDelete();
    session.dispose();
    await clearStarted();

    type(doc, ' + edit during the delete', origin);
    release();
    await settleEverything(world);

    expect(diskText(world, 'page-eng-handbook')).toBe('draft + edit during the delete');
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
    expect(unsynced.rows.size).toBe(1);
    // One delete, then one fresh copy: the delete is never repeated or skipped.
    expect(idb.deleteCalls).toBe(1);
    const connections = connectionsTo(world, 'page-eng-handbook');
    expect(connections).toHaveLength(2);
    // The reopened copy is closed (its handle released) and stays on disk.
    expect(connections[1].db).toBeNull();
    expect(doc.isDestroyed).toBe(true);
  });

  it('EF01 Session close: an edit that lands while markClean runs is written again and the page is listed again', async () => {
    await world.dirty.markDocDirty('page-eng-handbook', 'doc', 'eng');
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    const releaseRecord = hold((gate) => { unsynced.control.deleteGate = gate; });
    session.dispose();
    await vi.waitFor(() => expect(unsynced.control.deleteCalls).toBe(1));
    // The copy is gone and the page left the in-memory list; the record delete is still in flight.
    expect(diskExists(world, 'page-eng-handbook')).toBe(false);

    type(doc, ' + typed during markClean');
    releaseRecord();
    await settleEverything(world);

    expect(diskText(world, 'page-eng-handbook')).toBe('draft + typed during markClean');
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
    expect([...unsynced.rows.keys()]).toHaveLength(1);
  });

  it('EF01 Session close: two edits during one clear are both in the copy, which is reopened once', async () => {
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    const release = holdDiskDelete();
    session.dispose();
    await clearStarted();

    type(doc, ' + first');
    type(doc, ' + second');
    release();
    await settleEverything(world);

    expect(diskText(world, 'page-eng-handbook')).toBe('draft + first + second');
    expect(connectionsTo(world, 'page-eng-handbook')).toHaveLength(2);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
  });

  it.each([
    ['the provider', (_world: World, provider: unknown) => provider],
    ['the memory persistence', (w: World) => w.offline.MEMORY_PERSISTENCE_ORIGIN],
    ['an IndexeddbPersistence instance', (w: World) => new w.idbModule.IndexeddbPersistence('another-page', new Y.Doc())],
  ])('EF01 Session close: an update whose origin is %s is not a local edit and starts no write', async (_name, makeOrigin) => {
    const doc = new Y.Doc();
    doc.getText('content').insert(0, 'draft');
    const provider = new FakeProvider(true, true);
    const ack = { isConfirmed: () => true, pendingSince: () => null, subscribe: () => () => undefined, whenConfirmed: async () => true, probe: () => undefined, dispose: () => undefined };
    const session = world.collab.attachOfflineSession({ pageId: 'page-eng-handbook', kind: 'doc', doc, provider: provider as unknown as WebsocketProvider, getSpace: () => 'eng', ack });
    await session.ready;
    const origin = makeOrigin(world, provider);
    const release = holdDiskDelete();
    session.dispose();
    await clearStarted();

    type(doc, ' + from elsewhere', origin);
    release();
    await settleEverything(world);

    expect(diskExists(world, 'page-eng-handbook')).toBe(false);
    expect(connectionsTo(world, 'page-eng-handbook')).toHaveLength(1);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(false);
  });
});

describe('closing session: no edit', () => {
  it('EF01 Session close: a confirmed session without an edit clears the copy, and the page leaves the unsynced list only after the delete', async () => {
    await world.dirty.markDocDirty('page-eng-handbook', 'doc', 'eng');
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    const release = holdDiskDelete();
    session.dispose();
    await clearStarted();
    await new Promise((resolve) => setTimeout(resolve, 20));
    // The delete is still running: the only record of the copy must stay.
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
    expect(unsynced.control.deleteCalls).toBe(0);

    release();
    await settleEverything(world);

    expect(diskExists(world, 'page-eng-handbook')).toBe(false);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(false);
    expect(unsynced.rows.size).toBe(0);
    expect(connectionsTo(world, 'page-eng-handbook')).toHaveLength(1);
    expect(doc.isDestroyed).toBe(true);
  });

  it('EF01 Session close: an edited session that the server has not confirmed keeps its copy and lists the page', async () => {
    const { doc, session } = await openSession(world, 'page-eng-handbook', false);
    type(doc, ' + typed on a dead socket');

    session.dispose();
    await settleEverything(world);

    expect(idb.deleteCalls).toBe(0);
    expect(diskText(world, 'page-eng-handbook')).toBe('draft + typed on a dead socket');
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
  });

  it('EF01 Session close: a second dispose changes nothing', async () => {
    await world.dirty.markDocDirty('page-eng-handbook', 'doc', 'eng');
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    const release = holdDiskDelete();
    session.dispose();
    session.dispose();
    await clearStarted();
    type(doc, ' + edit');
    release();
    session.dispose();
    await settleEverything(world);

    expect(idb.deleteCalls).toBe(1);
    // The edit made the page owe a rewrite, so the record is never removed.
    expect(unsynced.control.deleteCalls).toBe(0);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
    expect(connectionsTo(world, 'page-eng-handbook')).toHaveLength(2);
    expect(diskText(world, 'page-eng-handbook')).toBe('draft + edit');
  });
});

describe('closing session: storage failures', () => {
  it('EF01 Session close: clear rejects, so the page stays listed, the document stays alive, and the next attempt clears again', async () => {
    await world.dirty.markDocDirty('page-eng-handbook', 'doc', 'eng');
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    idb.deleteFailure = new Error('QuotaExceededError: delete refused');
    session.dispose();

    await expect(world.collab.waitForOfflineSessionClosures()).rejects.toThrow('delete refused');

    expect(unsynced.control.deleteCalls).toBe(0);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
    expect(unsynced.rows.size).toBe(1);
    expect(doc.isDestroyed).toBe(false);

    await world.collab.waitForOfflineSessionClosures(true);
    await world.dirty.waitForDirtyDocWrites();

    expect(idb.deleteCalls).toBe(2);
    expect(diskExists(world, 'page-eng-handbook')).toBe(false);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(false);
    expect(doc.isDestroyed).toBe(true);
  });

  it('EF01 Session close: write rejects, so every later attempt rejects with the same error, and starts no clear and no clean', async () => {
    await world.dirty.markDocDirty('page-eng-handbook', 'doc', 'eng');
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    const release = holdDiskDelete();
    session.dispose();
    await clearStarted();
    type(doc, ' + edit the disk refuses');
    idb.storeFailure = new Error('QuotaExceededError: write refused');
    release();

    await expect(world.collab.waitForOfflineSessionClosures()).rejects.toThrow('write refused');
    idb.storeFailure = null;
    await expect(world.collab.waitForOfflineSessionClosures(true)).rejects.toThrow('write refused');
    await expect(world.collab.waitForOfflineSessionClosures(true)).rejects.toThrow('write refused');

    expect(idb.deleteCalls).toBe(1);
    expect(unsynced.control.deleteCalls).toBe(0);
    // The page stays listed: a clean would lose the edit that no disk holds.
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(true);
    // The copy that the failed write reopened is closed, also after the failure.
    expect(connectionsTo(world, 'page-eng-handbook').every((connection, index) => index === 0 || connection.db === null)).toBe(true);
    expect(doc.isDestroyed).toBe(false);
  });

  it('EF01 Session close: markClean rejects, so the copy is absent, and the next attempt cleans the record', async () => {
    await world.dirty.markDocDirty('page-eng-handbook', 'doc', 'eng');
    const { session } = await openSession(world, 'page-eng-handbook', true);
    unsynced.control.deleteFailure = new Error('record delete refused');
    session.dispose();

    await expect(world.collab.waitForOfflineSessionClosures()).rejects.toThrow('record delete refused');
    expect(diskExists(world, 'page-eng-handbook')).toBe(false);
    expect(unsynced.rows.size).toBe(1);

    await world.collab.waitForOfflineSessionClosures(true);
    await world.dirty.waitForDirtyDocWrites(true);

    expect(unsynced.rows.size).toBe(0);
    expect(world.dirty.isDocDirty('page-eng-handbook')).toBe(false);
  });
});

describe('closing session: the next session on the same page', () => {
  it('EF01 Session close: a session that opens while the closure runs waits for the rewrite and loads the edit', async () => {
    const { doc, session } = await openSession(world, 'page-eng-handbook', true);
    const release = holdDiskDelete();
    session.dispose();
    await clearStarted();
    type(doc, ' + typed during the delete');

    const next = new Y.Doc();
    const provider = new FakeProvider(false, false);
    const ack = { isConfirmed: () => false, pendingSince: () => 0, subscribe: () => () => undefined, whenConfirmed: async () => false, probe: () => undefined, dispose: () => undefined };
    const reopened = world.collab.attachOfflineSession({ pageId: 'page-eng-handbook', kind: 'doc', doc: next, provider: provider as unknown as WebsocketProvider, getSpace: () => 'eng', ack });
    let ready = false;
    void reopened.ready.then(() => { ready = true; });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(ready).toBe(false);

    release();
    await reopened.ready;
    expect(next.getText('content').toString()).toBe('draft + typed during the delete');

    reopened.dispose();
    await settleEverything(world);
  });
});
