/**
 * The one signal that crosses from the sync engine to an open editor: "the
 * page you have been editing locally now exists on the server". An open
 * session answers by connecting its socket — nothing else changes for it,
 * the id and the Y.Doc are the ones it already has.
 */
import type { PageMeta } from '@shared/contracts';
import { registerSessionCache } from '../../sessionCaches';

type Listener = (meta: PageMeta, signal?: AbortSignal) => unknown;

const listeners = new Map<string, Set<Listener>>();

const ANY = '*';

const assignedIds = new Map<string, { id: string; space: string }>();

registerSessionCache(() => assignedIds.clear());

/** An id assignment keeps the current editing mode; following a link does not. */
export function isAssignedPageId(from: string, to: string): boolean {
  return assignedIds.get(from)?.id === to;
}

export function assignedPage(from: string): Readonly<{ id: string; space: string }> | undefined {
  return assignedIds.get(from);
}

/** `id` of one page, or `'*'` for every page. Returns the unsubscribe. */
export function onLocalPageSynced(id: string, listener: Listener): () => void {
  const set = listeners.get(id) ?? new Set<Listener>();
  set.add(listener);
  listeners.set(id, set);

  return () => {
    set.delete(listener);

    if (set.size === 0) listeners.delete(id);
  };
}

export async function emitLocalPageSynced(meta: PageMeta, localId = meta.id, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  assignedIds.set(localId, { id: meta.id, space: meta.space });

  for (const key of [...new Set([localId, meta.id, ANY])]) {
    for (const listener of [...(listeners.get(key) ?? [])]) {
      try {
        signal?.throwIfAborted();
        await listener(meta, signal);
      } catch (error) {
        if (!signal?.aborted) {
          // eslint-disable-next-line no-console
          console.error('[offline] local-page-synced listener failed:', error);
        }

        throw error;
      }
    }
  }

  signal?.throwIfAborted();
}
