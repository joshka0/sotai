/**
 * The database of the data-migration tests: a migrated schema that holds the pages of server/sotaiLegacyPages.ts in the
 * state from before the rename, with an index that matches them. `useLegacyWorld()` sets it up for one test file.
 * `resetToLegacy()` puts every page back to that state and removes the marker row, so each test starts from the same data.
 */
import { afterAll, beforeAll, expect } from 'vitest';
import { query } from './db/pool.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import * as fixture from './fixture.js';
import { reindexPage } from './testWait.js';
import { IDS, INDEXED_IDS, MARKER_ROW, PAGES, page } from './sotaiLegacyPages.js';

// ---------------------------------------------------------------------------------------------------------------
// Database helpers
// ---------------------------------------------------------------------------------------------------------------

export interface ContentRow { page_id: string; body: string; properties: string; rev: string; updated_at: string; indexed_rev: string; deleted: boolean; ydoc_hex: string | null }

export interface VersionRow { page_id: string; rev: string; body: string; properties: string }

export const OLD_STAMP = '2026-01-15T10:00:00.000Z';

export async function contentRows(): Promise<ContentRow[]> {
  return query<ContentRow>(
    `SELECT page_id, body, properties, rev::text, updated_at::text, indexed_rev::text, deleted, encode(ydoc, 'hex') AS ydoc_hex
       FROM page_content WHERE page_id = ANY($1) ORDER BY page_id`, [IDS]);
}

export const contentOf = async (id: string): Promise<ContentRow> => (await contentRows()).find((r) => r.page_id === id) as ContentRow;

export async function versionRows(): Promise<VersionRow[]> {
  return query<VersionRow>('SELECT page_id, rev::text, body, properties FROM page_versions WHERE page_id = ANY($1) ORDER BY page_id, rev', [IDS]);
}

export const markerRows = async (): Promise<number> => (await query('SELECT 1 FROM schema_migrations WHERE name = $1', [MARKER_ROW])).length;

export const countOf = async (table: string): Promise<number> => Number((await query<{ n: string }>(`SELECT count(*)::text AS n FROM ${table}`))[0].n);

/** Puts every test page back into the state a database had before the rename, and removes the marker row. */
export async function resetToLegacy(): Promise<void> {
  await query('DELETE FROM schema_migrations WHERE name = $1', [MARKER_ROW]);
  await query(`DELETE FROM page_content WHERE page_id LIKE 'bulk-%'`);
  await query(`DELETE FROM page_versions WHERE page_id LIKE 'bulk-%' OR page_id LIKE 'late-%'`);
  await query(`DELETE FROM page_content WHERE page_id LIKE 'late-%'`);

  for (const p of PAGES) {
    const rev = p.versions.length + 1;
    await query(
      `UPDATE page_content SET body = $2, properties = $3, ydoc = $4, rev = $5, indexed_rev = CASE WHEN deleted THEN indexed_rev ELSE $5 END, ydoc_ahead = false, updated_at = $6 WHERE page_id = $1`,
      [p.id, p.old, p.oldProps ?? '', p.oldYdoc ? Buffer.from(p.oldYdoc) : null, rev, OLD_STAMP]);
    await query('DELETE FROM page_versions WHERE page_id = $1', [p.id]);

    for (const [vRev, vBody] of p.versions) {
      await query('INSERT INTO page_versions (page_id, rev, body, properties) VALUES ($1, $2, $3, $4)', [p.id, vRev, vBody, p.oldProps ?? '']);
    }
  }
}

export const INDEX_QUERIES: Record<string, string> = {
  pages: `SELECT id, path, kind, title, status, icon, frontmatter::text AS frontmatter FROM pages_index WHERE id = ANY($1) ORDER BY id`,
  links: `SELECT source_page_id, target_path, link_path, target_page_id, syntax, kind, fragment, display_text, line, context FROM page_links WHERE source_page_id = ANY($1) ORDER BY source_page_id, line, link_path, syntax, target_path`,
  headings: `SELECT page_id, position, level, text, slug, line FROM page_headings WHERE page_id = ANY($1) ORDER BY page_id, position`,
  tags: `SELECT page_id, tag, source, line FROM page_tags WHERE page_id = ANY($1) ORDER BY page_id, tag, source, line`,
  blocks: `SELECT page_id, block_id, line FROM page_blocks WHERE page_id = ANY($1) ORDER BY page_id, block_id`,
};

export async function indexState(): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};

  for (const [name, sql] of Object.entries(INDEX_QUERIES)) out[name] = await query(sql, [INDEXED_IDS]);

  return out;
}

/** The pages a full-text search finds for words that sit in the text of the pages, not in a marker. */
export async function searchHits(): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};

  for (const word of ['roadmap', 'acme', 'quarter', 'status']) {
    out[word] = (await query<{ id: string }>(`SELECT id FROM pages_index WHERE id = ANY($1) AND tsv @@ plainto_tsquery('english', $2) ORDER BY id`, [INDEXED_IDS, word])).map((r) => r.id);
  }

  return out;
}

export const world = {} as {
  space: string;
  owner: Awaited<ReturnType<typeof fixture.createUser>>;
  indexBefore: Record<string, unknown[]>;
  searchBefore: Record<string, string[]>;
};

/** Registers the setup and the teardown of the world in the calling test file. */
export function useLegacyWorld(): void {
  let teardown: () => Promise<void>;

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    world.owner = await fixture.createUser({ email: `rename-${Date.now()}@test.local`, name: 'Ines Duarte', isAdmin: true });
    world.space = (await fixture.createSpace(`Rename ${Date.now()}`, world.owner.id)).slug;
    const { textPage } = await import('./content/fixture.js');

    // The index of a database from before the rename was built by the old code, which read the old markers as the
    // markers they were. The new code reads the sotai form the same way. So the index is built from the sotai text,
    // and the stored text is then put back to the old form without touching the index.
    for (const p of PAGES) await textPage(world.space, p.path, p.expected, p.id);

    for (const p of PAGES) {
      if (p.expectedProps) await query('UPDATE page_content SET properties = $2 WHERE page_id = $1', [p.id, p.expectedProps]);
      await reindexPage(p.id);
    }

    await fixture.deletePage(page('archive').id, world.owner.id);
    world.indexBefore = await indexState();
    world.searchBefore = await searchHits();
    expect(world.indexBefore.pages, 'setup: the live pages are indexed').toHaveLength(INDEXED_IDS.length);
    await resetToLegacy();
    const stored = await contentRows();

    for (const p of PAGES) {
      expect(stored.find((r) => r.page_id === p.id)?.body, `setup: ${p.key} is stored in its old form`).toBe(p.old);
    }
  });

  afterAll(async () => {
    await deleteTestSpace(world.space).catch(() => {});
    await teardown?.();
  });
}
