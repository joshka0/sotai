
import * as audience from './notifications/audience.js';
import * as notificationSocket from './notifications/socket.js';
import { readPageProperties } from './properties.js';
import * as storage from './storage.js';

/** The NOTIFY channel the trigger of migration 049 writes to. */
export const PROPERTIES_SIGNAL_CHANNEL = 'sotai_page_properties';

/** More pages than this changed in one flush of a space: one space-wide frame instead of one per page. */
export const MAX_PAGES_PER_FLUSH = 25;

/**
 * The production timings (treeSignal.ts COALESCER_DEFAULTS explains each). Shorter than the tree's: a property edit
 * is one row, and the person across the table is waiting for it.
 */
export const PROPERTIES_COALESCER_DEFAULTS = {
  quietMs: 150,
  busyQuietMs: 400,
  maxWaitMs: 1500,
  minGapMs: 1000,
  maxGapMs: 4000,
  calmMs: 10_000,
} as const;

/** Page ids noted per space since its last flush; 'all' = the whole space (a resync). */
const pending = new Map<string, Set<string> | 'all'>();

/** A note from the trigger: `id` of `space` changed. The caller then notes `space` in its coalescer. */
export function recordChange(space: string, id: string): void {
  const current = pending.get(space);

  if (current === 'all') return;

  if (current) {
    current.add(id);

    return;
  }

  pending.set(space, new Set([id]));
}

/** Everything in `space` may have changed (the listener was away). */
export function recordSpace(space: string): void {
  pending.set(space, 'all');
}

export function clearPending(): void {
  pending.clear();
}

/** The coalescer's flush for `space`: one frame per changed page to the sessions that may read it. Never throws. */
export async function flushSpace(space: string): Promise<void> {
  const ids = pending.get(space);
  pending.delete(space);

  if (!ids) return;

  try {
    const readers = await audience.sessionsThatCanReadSpace(space);

    if (readers.size === 0) return;

    if (ids === 'all' || ids.size > MAX_PAGES_PER_FLUSH) {
      notificationSocket.sendToSessions(readers, { type: 'page-properties', space });

      return;
    }

    for (const id of ids) {
      const entry = await storage.getEntry(id);

      // Gone (deleted) or moved to another space in between: the tree signal tells that story.
      if (!entry || entry.space !== space) continue;
      const allowed = await audience.sessionsThatCanReadPage(entry, readers);

      if (allowed.size === 0) continue;
      let etag: string | null = null;

      try {
        etag = (await readPageProperties(entry, false)).etag;
      } catch {
        // Unreadable right now: no etag means "refetch" to every tab.
      }

      notificationSocket.sendToSessions(allowed, { type: 'page-properties', space, pageId: id, etag });
    }
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(`[properties-signal] could not fan out a change in "${space}": ${(err as Error).message}`);
  }
}
