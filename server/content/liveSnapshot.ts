import * as Y from 'yjs';
import { docs } from './roomRegistry.js';
import { yEngineFor } from './yjsEngine.js';

/** Called under the content lock, so a late room participates in this write. */
export function mergeLiveSnapshot(pageId: string, snapshot: Uint8Array | null): Uint8Array | null {
  const live = docs.get(pageId);

  if (!live || yEngineFor(live).encodeStateVector(live).length === 1) return snapshot;
  const merged = new Y.Doc();

  try {
    const E = yEngineFor(merged);

    if (snapshot) E.applyUpdate(merged, snapshot);
    E.applyUpdate(merged, yEngineFor(live).encodeStateAsUpdate(live));

    return E.encodeStateAsUpdate(merged);
  } finally {
    merged.destroy();
  }
}

/** Publication follows COMMIT and looks up the room again. */
export function publishSnapshot(pageId: string, snapshot: Uint8Array): void {
  const live = docs.get(pageId);

  if (!live) return;
  const E = yEngineFor(live);

  if (!E.snapshotContainsUpdate(E.snapshot(live), snapshot)) E.applyUpdate(live, snapshot);
}
