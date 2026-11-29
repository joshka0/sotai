import { installSession, type SessionStamp } from './session/unauthorized';

export interface Input {
  a: string;
  b: string;
  space: string;
  page: string;
}

export const check = (value: unknown, message: string): void => {
  if (!value) throw new Error(message);
};

export const equal = (actual: unknown, expected: unknown, message: string): void =>
  check(JSON.stringify(actual) === JSON.stringify(expected), `${message}: ${JSON.stringify(actual)} != ${JSON.stringify(expected)}`);

export const latch = () => {
  let release = () => {};

  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { promise, release };
};

export const until = async (predicate: () => boolean, message: string): Promise<void> => {
  const end = performance.now() + 12_000;

  while (!predicate()) {
    if (performance.now() > end) throw new Error(message);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
};

export const stamp = (generation: number): SessionStamp => ({ instance: 'independent-browser', generation });

export const install = (id: string, generation = 1) => installSession(stamp(generation), () => {}, id);

export async function errorOf(work: Promise<unknown>): Promise<string> {
  try {
    await work;

    return 'success';
  } catch (error) {
    return error instanceof Error ? error.name : String(error);
  }
}

export async function database(name: string, version?: number, upgrade?: (db: IDBDatabase) => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = version === undefined ? indexedDB.open(name) : indexedDB.open(name, version);
    request.onupgradeneeded = () => upgrade?.(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function rows(db: IDBDatabase, store: string): Promise<unknown[]> {
  return new Promise((resolve, reject) => {
    const request = db.transaction(store).objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function put(db: IDBDatabase, store: string, value: unknown, key?: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
