/**
 * Writers of a page's order and icon (and a document's cover): the value goes into the committed body where the
 * kind keeps it (front matter, board header, table or form schema block), and the index writer copies it into the
 * index row after the commit (ADR 0025). Each decides "nothing to change" from the locked content row, never from
 * the index row, which can lag behind the committed body. A PDF, Office file or base keeps them only in the index
 * row: their setters take the content row lock first, then the index row (R5).
 */
import { withTransaction } from '../db/pool.js';
import { badRequest, notFound } from '../errors.js';
import { mergeFrontmatter } from '../frontmatter.js';
import { currentSotaiKeys, readSotaiKeys, resolveIconCoverOverride, withTablePageFields, type PageIndexEntry } from '../storage.js';
import type { SotaiFrontmatter } from '../frontmatter.js';
import { splitStoredFile } from '../frontmatterBlock.js';
import { splitBoardHeader, withBoardHeader } from './boardFile.js';
import * as content from './pageContent.js';

const UNCHANGED = (body: string) => ({ body, skip: true });

/** A document's Sotai keys. Front matter that is not YAML cannot take a new value: the caller sends a valid whole file. */
function readableKeys(body: string): SotaiFrontmatter {
  const keys = readSotaiKeys(body);

  if (!keys) throw badRequest('the page front matter is not valid YAML; save the whole file with valid front matter first');

  return keys;
}

/** A document's icon and cover: a string sets one, null clears it, undefined keeps the committed value. */
export async function setDocIconCover(entry: PageIndexEntry, icon: string | null | undefined, cover: string | null | undefined): Promise<void> {
  // A property edit is a body write (rule 19): the committed frontmatter is
  // rewritten in place, rev and an explicit version commit with it (rule 6).
  await content.writePageContent('own', entry.id, (row) => {
    const current = readableKeys(row.body);
    const nextIcon = resolveIconCoverOverride(icon, current.icon);
    const nextCover = resolveIconCoverOverride(cover, current.cover);

    if (nextIcon === current.icon && nextCover === current.cover) return UNCHANGED(row.body);

    return { body: mergeFrontmatter(row.body, { id: entry.id, ...current, icon: nextIcon, cover: nextCover }, splitStoredFile(row.body).body), version: true };
  });
}

export async function setDocOrder(entry: PageIndexEntry, order: number): Promise<void> {
  await content.writePageContent('own', entry.id, (row) => {
    const current = readableKeys(row.body);

    if (current.order === order) return UNCHANGED(row.body);

    return { body: mergeFrontmatter(row.body, { id: entry.id, ...current, order }, splitStoredFile(row.body).body), version: true };
  });
}

/**
 * setDocOrder's BOARD twin. A `.excalidraw.svg` has no frontmatter, so the
 * order goes where the id already lives: a leading `<!-- sotai-order: N -->`
 * comment (see splitBoardHeader). The file is re-read fresh and only its
 * comment block is rewritten — `rest` (the `<svg>` element and the base64
 * excalidraw scene embedded in its `<metadata>`) is copied through
 * unparsed, so an order-only write can never disturb the drawing itself.
 */
export async function setBoardOrder(entry: PageIndexEntry, order: number): Promise<void> {
  if (entry.kind !== 'board') throw badRequest('page is not a board');
  await content.writePageContent('own', entry.id, (row) => {
    // Read title/icon straight off the locked body — an order-only write must
    // never wipe either (same reasoning writeBoardSvg documents below).
    const header = splitBoardHeader(row.body);

    if (header.order === order) return UNCHANGED(row.body);

    return { body: withBoardHeader(row.body, entry.id, order, header.title, header.icon), version: true };
  });
}

/**
 * setDocIconCover's BOARD twin. A board's icon rides the `sotai-icon` header
 * comment (see splitBoardHeader/encodeBoardHeaderValue), set directly, the
 * same shape setBoardOrder above uses. `icon` sets it; undefined clears it.
 */
export async function setBoardIcon(entry: PageIndexEntry, icon: string | undefined): Promise<void> {
  if (entry.kind !== 'board') throw badRequest('page is not a board');
  await content.writePageContent('own', entry.id, (row) => {
    const header = splitBoardHeader(row.body);

    if (header.icon === icon) return UNCHANGED(row.body);

    return { body: withBoardHeader(row.body, entry.id, header.order, header.title, icon), version: true };
  });
}

/** A table's or form's order and icon, beside its schema: written only when the locked body has other values. */
async function setSchemaFields(entry: PageIndexEntry, next: (current: { order?: number; icon?: string }) => { order?: number; icon?: string }): Promise<void> {
  await content.writePageContent('own', entry.id, (row) => {
    const current = currentSotaiKeys(row.body);
    const { order, icon } = next(current);

    if (order === current.order && icon === current.icon) return UNCHANGED(row.body);

    return { body: withTablePageFields(row.body, order, icon), version: true };
  });
}

/**
 * setDocOrder's TABLE twin (round 26 made `.table.md` a third orderable kind
 * in the very same tree). A table file DOES have frontmatter — but it's the
 * table's SCHEMA, owned by shared/tables/codec.ts, so `order` is set with
 * gray-matter on the leading block alone (body untouched, `lineWidth: -1` to
 * match the codec's own dump options) rather than by round-tripping the doc
 * through parse/serialize. See writeTableDoc for the other half: a normal
 * table write re-applies the order the codec knows nothing about.
 */
export async function setTableOrder(entry: PageIndexEntry, order: number): Promise<void> {
  if (entry.kind !== 'table') throw badRequest('page is not a data table');
  await setSchemaFields(entry, (current) => ({ ...current, order }));
}

/** Persists a data-table page icon beside its schema without reserializing rows. */
export async function setTableIcon(entry: PageIndexEntry, icon: string | undefined): Promise<void> {
  if (entry.kind !== 'table') throw badRequest('page is not a data table');
  await setSchemaFields(entry, (current) => ({ ...current, icon }));
}

/** setTableOrder's FORM twin — a form's frontmatter is its own definition (shared/forms/codec.ts owns it), same "gray-matter on the leading block alone" trick withTablePageFields already does for a table's schema. */
export async function setFormOrder(entry: PageIndexEntry, order: number): Promise<void> {
  if (entry.kind !== 'form') throw badRequest('page is not a form');
  await setSchemaFields(entry, (current) => ({ ...current, order }));
}

/** setTableIcon's FORM twin. */
export async function setFormIcon(entry: PageIndexEntry, icon: string | undefined): Promise<void> {
  if (entry.kind !== 'form') throw badRequest('page is not a form');
  await setSchemaFields(entry, (current) => ({ ...current, icon }));
}


/**
 * An index-only field of a base, PDF or Office page, under the content row lock and then its index row (R5). The
 * index row is this field's only home, so the locked row decides whether it changes.
 */
async function setIndexOnlyField(id: string, column: 'sort_order' | 'icon', value: number | string | null): Promise<void> {
  await withTransaction(async (db) => {
    const locked = await db.query<{ deleted: boolean }>('SELECT deleted FROM page_content WHERE page_id = $1 FOR UPDATE', [id]);

    if (!locked.rows[0] || locked.rows[0].deleted) throw notFound('page');
    await db.query('SELECT 1 FROM pages_index WHERE id = $1 FOR NO KEY UPDATE', [id]);
    await db.query(`UPDATE pages_index SET ${column} = $2 WHERE id = $1 AND ${column} IS DISTINCT FROM $2`, [id, value]);
  });
}

export async function setBinaryPageOrder(entry: PageIndexEntry, order: number): Promise<void> {
  if (entry.kind !== 'pdf' && entry.kind !== 'office' && entry.kind !== 'base' && entry.kind !== 'artifact') throw badRequest('page is not a PDF, office file or base');
  await setIndexOnlyField(entry.id, 'sort_order', order);
}

export async function setBinaryPageIcon(entry: PageIndexEntry, icon: string | undefined): Promise<void> {
  if (entry.kind !== 'pdf' && entry.kind !== 'office' && entry.kind !== 'base' && entry.kind !== 'artifact') throw badRequest('page is not a PDF, office file or base');
  await setIndexOnlyField(entry.id, 'icon', icon ?? null);
}
