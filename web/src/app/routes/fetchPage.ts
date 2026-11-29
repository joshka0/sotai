import type { PageDoc } from '@shared/contracts';
import { api, ApiError } from '../api';
import { getLocalPage, localPageDoc, localPagesReady } from '../offline';

/**
 * Round 26 (DATA TABLES) — WORKAROUND, remove once SERVER catches up.
 *
 * `GET /api/pages/:id` still branches only two ways: `kind === 'doc'` reads
 * markdown, and EVERYTHING else falls through to `storage.readBoardSvg(id)`,
 * which rejects a non-board with a 400 (`page is not a board`). The canonical
 * page fetch therefore cannot describe a table at all — without this, the
 * shell can't even learn that the page IS one.
 *
 * `GET /api/tables/:id` answers with the page's own PageMeta (plus the table
 * body, which this path ignores — the live surface reads the document from
 * the CRDT), so it can stand in for identity. server/** belongs to another
 * agent this round; the real fix there is one `if (entry.kind === 'table')`
 * arm returning `{ ...toPageMeta(entry), markdown: <raw file> }`, and this
 * fallback simply stops firing the moment it lands.
 *
 * Exported for its test only.
 */
export async function fetchPage(id: string, signal?: AbortSignal): Promise<PageDoc> {
  // A page created while there was no network has no file on the server yet —
  // asking for it would 404 (or fail outright) and the page the user just made
  // would open as an error. The registry answers instead; the body itself is in
  // the page's Y.Doc, as for any live page. Wait for the registry first: on a
  // fresh load of a local page's URL nothing has read it from storage yet.
  await localPagesReady();
  signal?.throwIfAborted();
  const local = getLocalPage(id);

  if (local) return localPageDoc(local);

  try {
    return await api.getPage(id);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 400) throw err;
    signal?.throwIfAborted();

    try {
      const snapshot = await api.getTable(id);

      return snapshot.meta;
    } catch {
      // Not a table either — surface the ORIGINAL failure, not this one.
      throw err;
    }
  }
}
