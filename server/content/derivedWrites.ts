/**
 * Content writers derived from a locked row: a table patch under its lock, and
 * whole-body restores of a form and a base. The index follows each commit
 * (indexPage.ts).
 */
import * as Y from 'yjs';
import { yEngineFor } from './yjsEngine.js';
import type { SavedPageMeta, TableDoc } from '../../shared/contracts.js';
import type { PageIndexEntry } from '../storage.js';
import { isFormParseError, parseFormFile } from '../../shared/forms/index.js';
import { isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import { composeTableFile, readFreshTableDoc, requireEntry, toPageMeta } from '../storage.js';
import { badRequest } from '../errors.js';
import * as content from './pageContent.js';
import { savedMeta } from './savedPage.js';

/**
 * Applies a transformation to the LOCKED table (rule 1, finding 8), the shape
 * `tables/core.applyPatch` uses for a closed room: the patch is applied to the
 * committed table inside the row lock, never to a copy read before it. The
 * snapshot follows the same transition (finding 4).
 */
export async function updateTableDoc(
  id: string,
  produce: (
    current: TableDoc,
    row: { body: string; ydoc: Uint8Array | null },
    entry: PageIndexEntry,
  ) => { doc: TableDoc; ydoc?: Uint8Array } | null,
  opts: { force?: boolean } = {},
): Promise<{ meta: SavedPageMeta; doc: TableDoc }> {
  const entry = await requireEntry(id);

  if (entry.kind !== 'table') throw badRequest('page is not a data table');
  let next: TableDoc | undefined;

  const result = await content.writePageContent(content.callerWriteScope(), id, async (row) => {
    const parsed = parseTableFile(row.body);

    if (isTableParseError(parsed)) throw badRequest(`table file is invalid: ${parsed.message}`);
    let current = parsed;

    if (row.ydoc) {
      const working = new Y.Doc();

      try {
        yEngineFor(working).applyUpdate(working, row.ydoc);
        const { tableDocFromYDoc, isTableYDocSeeded, withSerializableProse } = await import('../collab.js');

        if (isTableYDocSeeded(working)) current = withSerializableProse(tableDocFromYDoc(working));
      } finally {
        working.destroy();
      }
    }

    const produced = produce(current, row, entry);

    if (!produced) return { body: row.body, skip: true };
    next = produced.doc;
    const body = composeTableFile(produced.doc, entry, row.body);

    if (!opts.force && row.body === body && composeTableFile(current, entry, row.body) === body) return { body, skip: true };
    const { tableSnapshotFor } = await import('../collab.js');

    return { body, ydoc: produced.ydoc ?? tableSnapshotFor(row.ydoc, produced.doc), version: true };
  });

  if (result.status !== 'committed' || !next) return { meta: await savedMeta(id, toPageMeta(entry)), doc: await readFreshTableDoc(id) };

  return { meta: await savedMeta(id, toPageMeta(entry)), doc: next };
}

/**
 * A version restore for a form (rules 6, 8, 19; finding 15): the WHOLE requested
 * text commits, its metadata and own properties included, with an explicit
 * version — not the current metadata kept.
 */
export async function restoreFormWhole(scope: content.WriteScope, id: string, whole: string): Promise<void> {
  const entry = await requireEntry(id);

  if (entry.kind !== 'form') throw badRequest('page is not a form');
  const parsed = parseFormFile(whole);

  if (isFormParseError(parsed)) throw badRequest(`revision is not a valid form: ${parsed.message}`);
  await content.writePageContent(scope, id, () => ({ body: whole, version: true }));
}

/** F15: a base version restore always commits the whole historical text, even when it equals the current body. */
export async function restoreBaseWhole(scope: content.WriteScope, id: string, whole: string, properties?: string): Promise<void> {
  const entry = await requireEntry(id);

  if (entry.kind !== 'base') throw badRequest('page is not a base');
  await content.writePageContent(scope, id, () => ({ body: whole, properties, version: true }));
}
