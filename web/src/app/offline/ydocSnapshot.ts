export function writeSnapshot(db: IDBDatabase, snapshot: Uint8Array): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('updates', 'readwrite');
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('offline transaction failed'));
    transaction.onabort = () => reject(transaction.error ?? new Error('offline transaction aborted'));

    try {
      transaction.objectStore('updates').add(snapshot);
    } catch (error) {
      transaction.abort();
      reject(error);
    }
  });
}

export async function recoverSnapshot(name: string, snapshot: Uint8Array): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (blocked) {
        request.transaction?.abort();

        return;
      }

      if (!request.result.objectStoreNames.contains('updates')) request.result.createObjectStore('updates', { autoIncrement: true });

      if (!request.result.objectStoreNames.contains('custom')) request.result.createObjectStore('custom');
    };

    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };

    request.onerror = () => reject(request.error ?? new Error('offline database open failed'));
    request.onblocked = () => {
      blocked = true;
      reject(new Error('offline database open blocked'));
    };
  });

  try {
    await writeSnapshot(db, snapshot);
  } finally {
    db.close();
  }
}
