import { reportOfflineStorageUnavailable } from './retainedWork';
import type { OfflineOwner } from './ownership';
/**
 * The small key-value stores offline mode keeps in the browser, behind one
 * interface with two implementations: IndexedDB where there is one, plain
 * memory where there is not (jsdom, a private window that refuses storage).
 * Memory means "this tab only" — offline work then survives everything
 * except closing the tab, which is still strictly better than refusing to
 * work at all.
 *
 * Not localStorage: a board's Yjs state alone can outgrow its ~5 MB, and its
 * API is synchronous. The Yjs documents themselves are NOT in here — they
 * live in their own per-page databases, written by y-indexeddb (see
 * ydocPersistence.ts); this database holds the bookkeeping around them.
 */
const DB_NAME = 'folio-offline';
const DB_VERSION = 2;

/** `pages`: pages created offline, not on the server yet. `dirty`: server pages with local edits the server has not seen. */
export type StoreName = 'pages' | 'dirty';

const OWNED_STORES = ['owned-pages', 'owned-dirty'] as const;
interface OwnedRow<T> { key: string; value: T }

export interface KeyValueStore<T> {
  getAll(): Promise<T[]>;
  put(value: T): Promise<void>;
  delete(key: string): Promise<void>;
  discardVolatile?(keys: ReadonlySet<string>): Map<string, T | undefined>;
}

interface Retainer {
  retain: () => Promise<void>;
  volatileKeys: () => string[];
  acknowledge: (keys: ReadonlySet<string>) => void;
  acknowledgeDeletes: (keys: ReadonlySet<string>) => void;
}
const retainers = new Map<StoreName, Retainer>();

export async function retainOfflineStoreWrites(): Promise<void> {
  const results = await Promise.allSettled([...retainers.values()].map(retainer => retainer.retain()));
  const failed = results.find(result => result.status === 'rejected');
  if (failed?.status === 'rejected') throw failed.reason;
}

export function volatileOfflineStoreKeys(): string[] {
  return [...new Set([...retainers.values()].flatMap(retainer => retainer.volatileKeys()))];
}

export function acknowledgeOfflineStoreWrites(keys: ReadonlySet<string>): void {
  for (const retainer of retainers.values()) retainer.acknowledge(keys);
}

export function acknowledgeOfflineStoreDeletes(name: StoreName, keys: ReadonlySet<string>): void {
  retainers.get(name)?.acknowledgeDeletes(keys);
}

let opening: Promise<IDBDatabase> | null = null;
/**
 * True while an open request that another tab holds up is still queued in the
 * browser. It completes only when that tab closes its connection, and every
 * later open request of this origin waits behind it without any event. So no
 * second request starts until it settles: callers use memory meanwhile.
 */
let upgradeQueued = false;
/**
 * A request queued behind another tab's held-up upgrade gets no `blocked`
 * event at all. After this long without an answer, the tab uses memory.
 */
const OPEN_DEADLINE_MS = 3000;

function openDb(): Promise<IDBDatabase> {
  if (upgradeQueued) return Promise.reject(new Error('indexedDB open held up by another tab'));
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    let refused = false;
    const refuse = (reason: string) => { refused = true; upgradeQueued = true; reject(new Error(reason)); };
    const deadline = setTimeout(() => refuse('indexedDB open got no answer: another tab holds the database'), OPEN_DEADLINE_MS);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of OWNED_STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      clearTimeout(deadline);
      const db = request.result;
      if (refused) { upgradeQueued = false; db.close(); return; }
      db.onversionchange = () => { db.close(); opening = null; };
      resolve(db);
    };
    request.onerror = () => { clearTimeout(deadline); upgradeQueued = false; reject(request.error ?? new Error('indexedDB open failed')); };
    request.onblocked = () => { clearTimeout(deadline); refuse('indexedDB open blocked by another tab'); };
  }).catch((error) => {
    opening = null;
    throw error;
  });
  return opening;
}

function run<R>(name: string, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<R>): Promise<R> {
  return openDb().then(
    (db) =>
      new Promise<R>((resolve, reject) => {
        const tx = db.transaction(name, mode);
        const request = work(tx.objectStore(name));
        tx.oncomplete = () => resolve(request.result);
        tx.onerror = () => reject(tx.error ?? request.error ?? new Error('indexedDB transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('indexedDB transaction aborted'));
      }),
  );
}

export function memoryStore<T>(keyOf: (value: T) => string): KeyValueStore<T> {
  const items = new Map<string, T>();
  return {
    getAll: async () => [...items.values()],
    put: async (value) => void items.set(keyOf(value), value),
    delete: async (key) => void items.delete(key),
  };
}

export function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

/**
 * IndexedDB when it works, memory when it does not — decided per call, so a
 * store that failed once (quota, a browser that revokes storage mid-session)
 * keeps answering from memory instead of rejecting every write after it.
 */
export function openStore<T extends object>(name: StoreName, keyOf: (value: T) => string): KeyValueStore<T> {
  const memory = memoryStore<T>(keyOf);
  type Change = { kind: 'put'; value: T } | { kind: 'delete'; key: string };
  const pending = new Map<string, Change>();
  const durable = new Map<string, T>();
  let broken = !hasIndexedDb();
  let serial: Promise<void> = Promise.resolve();
  const enqueue = (work: () => Promise<void>): Promise<void> => {
    const attempt = serial.then(work);
    serial = attempt.catch(() => undefined);
    return attempt;
  };
  const write = (change: Change): Promise<void> => change.kind === 'put'
    ? run(`owned-${name}`, 'readwrite', store => store.put({ key: keyOf(change.value), value: change.value })).then(() => undefined)
    : run(`owned-${name}`, 'readwrite', store => store.delete(change.key)).then(() => undefined);
  const record = (key: string, change: Change): void => {
    if (change.kind === 'put') durable.set(key, change.value);
    else durable.delete(key);
    if (pending.get(key) === change) pending.delete(key);
  };
  const remember = (key: string, change: Change): Promise<void> => {
    pending.set(key, change);
    return enqueue(async () => {
      if (broken) return;
      try {
        await write(change);
        record(key, change);
      } catch (error) {
        broken = true;
        // eslint-disable-next-line no-console
        console.warn(`[offline] IndexedDB store "${name}" unavailable, keeping this tab's data in memory:`, error);
      }
    });
  };
  retainers.set(name, {
    retain: () => enqueue(async () => {
      while (pending.size) {
        for (const [key, change] of pending) {
          await write(change);
          record(key, change);
        }
      }
      broken = false;
    }),
    volatileKeys: () => [...pending].filter(([, change]) => change.kind === 'put').map(([key]) => key),
    acknowledge: keys => { for (const key of keys) pending.delete(key); },
    acknowledgeDeletes: keys => {
      for (const key of keys) if (pending.get(key)?.kind === 'delete') pending.delete(key);
    },
  });
  const guard = async <R>(idb: () => Promise<R>, fallback: () => Promise<R>): Promise<R> => {
    if (broken) return fallback();
    try {
      return await idb();
    } catch (error) {
      broken = true;
      reportOfflineStorageUnavailable();
      // eslint-disable-next-line no-console
      console.warn(`[offline] IndexedDB store "${name}" unavailable, keeping this tab's data in memory:`, error);
      return fallback();
    }
  };
  return {
    getAll: () => guard(async () => {
      const db = await openDb();
      const owned = await run<OwnedRow<T>[]>(`owned-${name}`, 'readonly', store => store.getAll());
      const legacy = db.objectStoreNames.contains(name) ? await run<T[]>(name, 'readonly', store => store.getAll()) : [];
      const values = [...legacy.map(value => ({ ...value, ownerId: undefined })), ...owned.map(row => row.value)];
      durable.clear();
      for (const value of values) durable.set(keyOf(value), value);
      return values;
    }, memory.getAll),
    put: async (value) => {
      // Memory always gets the write too: it is what a later fallback reads.
      await memory.put(value);
      await remember(keyOf(value), { kind: 'put', value });
    },
    delete: async (key) => {
      await memory.delete(key);
      await remember(key, { kind: 'delete', key });
    },
    discardVolatile: keys => {
      const previous = new Map<string, T | undefined>();
      for (const key of keys) {
        if (!pending.has(key)) continue;
        pending.delete(key);
        const value = durable.get(key);
        previous.set(key, value);
        if (value === undefined) void memory.delete(key);
        else void memory.put(value);
      }
      return previous;
    },
  };
}
