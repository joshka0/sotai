/**
 * Moves this browser's settings and unsent drafts from the keys of the old product name to
 * their current keys. A value already under the current key wins. A storage that refuses
 * a read or a write leaves the app to start with its defaults.
 */
const LEGACY_PREFIXES = ['folio:', 'folio.'];

export function moveLegacyStorage(storage: Storage): void {
  try {
    const keys: string[] = [];

    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);

      if (key !== null && LEGACY_PREFIXES.some((prefix) => key.startsWith(prefix))) keys.push(key);
    }

    for (const key of keys) {
      try {
        const current = `sotai${key.slice('folio'.length)}`;
        const value = storage.getItem(key);

        if (value !== null && storage.getItem(current) === null) storage.setItem(current, value);
        storage.removeItem(key);
      } catch {
        // Keep this source for a later attempt; other settings can still move.
      }
    }
  } catch {
    // Private mode or a full quota. The old keys stay for the next start.
  }
}
