/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, "Data migration" (D1 to D14).
 *
 * migrateStoredMarkers() runs at server start, after the SQL migrations. It rewrites the Folio markers that stored page
 * text carries (page_content, page_versions, and the Yjs snapshot of a page) to their Sotai form, once, and records the
 * row `data:sotai-markers` in schema_migrations. No person edited a page, so it must leave no trace of an edit.
 *
 * The tests build the state of a database from before the rename in a migrated schema (real pages, real index, Yjs
 * snapshots as an open room stores them, versions, a trashed table), then run the real function. Each expected text is
 * written by hand from the same template as its old text, with the marker words as the only difference.
 * This file: D1 to D8, D12, D14 on one run over the whole legacy state, and D6. D9, D10 and D13 are in
 * sotaiDataMigrationFailures.test.ts, D11 in sotaiDataMigrationOldClient.test.ts. The pages are in sotaiLegacyPages.ts.
 */
import * as Y from 'yjs';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { query } from './db/pool.js';
import { sweepIndex } from './testWait.js';
import { tableDocFromYDoc } from './collab.js';
import { migrateStoredMarkers } from './sotaiDataMigration.js';
import { IDS, INDEXED_IDS, MARKER_ROW, PAGES, PIPELINE_HEAD, PIPELINE_TAIL, page, ydocText } from './sotaiLegacyPages.js';
import { type ContentRow, contentRows, countOf, indexState, markerRows, resetToLegacy, searchHits, useLegacyWorld, versionRows, type VersionRow, world } from './sotaiLegacyWorld.js';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

useLegacyWorld();

describe('the first run over a database from before the rename', () => {
  let result: { rows: number; changed: number };
  let before: { content: ContentRow[]; versions: VersionRow[]; versionCount: number; historyCount: number };
  let after: { content: ContentRow[]; versions: VersionRow[]; versionCount: number; historyCount: number };
  let indexRightAfter: Record<string, unknown[]>;

  beforeAll(async () => {
    await resetToLegacy();
    const snap = async () => ({ content: await contentRows(), versions: await versionRows(), versionCount: await countOf('page_versions'), historyCount: await countOf('page_change_history') });
    before = await snap();
    result = await migrateStoredMarkers();
    after = await snap();
    indexRightAfter = await indexState();
  });

  const row = (rows: ContentRow[], id: string): ContentRow => rows.find((r) => r.page_id === id) as ContentRow;

  it('D1: every page body and properties value holds the sotai markers, and quoted text stays', () => {
    for (const p of PAGES) {
      expect(row(after.content, p.id).body, `${p.key} body`).toBe(p.expected);
      expect(row(after.content, p.id).properties, `${p.key} properties`).toBe(p.expectedProps ?? '');
    }

    expect(result.changed).toBeGreaterThan(0);
    expect(result.rows).toBeGreaterThanOrEqual(result.changed);
  });

  it('D2: every stored version holds the sotai markers, and quoted text stays', () => {
    for (const p of PAGES) {
      for (const [rev, , expectedBody] of p.versions) {
        const v = after.versions.find((r) => r.page_id === p.id && r.rev === String(rev));
        expect(v?.body, `${p.key} version ${rev} body`).toBe(expectedBody);
        expect(v?.properties, `${p.key} version ${rev} properties`).toBe(p.expectedProps ?? '');
      }
    }
  });

  it('D3: the Yjs text of a document is its rewritten body, so the old markers cannot return from the snapshot', () => {
    for (const p of PAGES.filter((x) => x.oldYdoc && x.key !== 'pipeline')) {
      const r = row(after.content, p.id);
      expect(ydocText(Buffer.from(r.ydoc_hex as string, 'hex')), `${p.key} snapshot text`).toBe(p.expected);
      expect(ydocText(Buffer.from(r.ydoc_hex as string, 'hex')), `${p.key} snapshot text equals its body`).toBe(r.body);
    }
  });

  it('D4: a page without a snapshot has none afterwards', () => {
    for (const p of PAGES.filter((x) => x.oldYdoc === null)) {
      expect(row(after.content, p.id).ydoc_hex, `${p.key} snapshot`).toBeNull();
    }
  });

  it('D5 and D7: a page with only quoted old text, and a page with no old text, are left exactly as they were', () => {
    for (const key of ['howto', 'clean']) {
      const id = page(key).id;
      expect(row(after.content, id), `${key} content row`).toEqual(row(before.content, id));
      expect(after.versions.filter((v) => v.page_id === id), `${key} versions`).toEqual(before.versions.filter((v) => v.page_id === id));
    }
  });

  it('D7: a page that changed keeps its revision, its content time and its index revision', () => {
    for (const p of PAGES.filter((x) => x.changes)) {
      const a = row(after.content, p.id);
      const b = row(before.content, p.id);
      expect({ rev: a.rev, updated_at: a.updated_at, indexed_rev: a.indexed_rev }, `${p.key}`).toEqual({ rev: b.rev, updated_at: b.updated_at, indexed_rev: b.indexed_rev });
    }
  });

  it('D8: the run adds no page version and no change history row', async () => {
    expect(after.versionCount).toBe(before.versionCount);
    expect(await countOf('page_change_history')).toBe(before.historyCount);

    for (const id of IDS) {
      expect(after.versions.filter((v) => v.page_id === id).map((v) => v.rev), id).toEqual(before.versions.filter((v) => v.page_id === id).map((v) => v.rev));
    }
  });

  it('D12: the head and tail of a table snapshot hold the sotai markers, and the rows are untouched', () => {
    const r = row(after.content, page('pipeline').id);
    const doc = new Y.Doc();
    Y.applyUpdate(doc, new Uint8Array(Buffer.from(r.ydoc_hex as string, 'hex')));
    const table = tableDocFromYDoc(doc);
    expect(table.head).toBe(PIPELINE_HEAD('sotai'));
    expect(table.tail).toBe(PIPELINE_TAIL('sotai'));
    const old = new Y.Doc();
    Y.applyUpdate(old, new Uint8Array(page('pipeline').oldYdoc as Uint8Array));
    const oldTable = tableDocFromYDoc(old);
    expect(table.rows).toEqual(oldTable.rows);
    expect(table.columns).toEqual(oldTable.columns);
    expect(table.meta).toEqual(oldTable.meta);
  });

  it('D14: the index rows, the page links and the search results are what they were', async () => {
    expect(indexRightAfter).toEqual(world.indexBefore);
    await sweepIndex();
    expect(await indexState(), 'the index changed after the sweeper ran over the migrated pages').toEqual(world.indexBefore);
    expect(await searchHits(), 'full-text search answers differently').toEqual(world.searchBefore);
    expect((world.indexBefore.links as Array<{ source_page_id: string }>).filter((l) => l.source_page_id === page('q3').id).length, 'setup: the plan page has links').toBeGreaterThan(0);
    expect(world.searchBefore.roadmap, 'setup: the search finds the plan page').toContain('q3plan01');
  });

  it('D6: the marker row exists once', async () => {
    expect(await markerRows()).toBe(1);
  });
});

describe('D6: a second run', () => {
  it('changes no row, whether or not the marker row exists, and does not run once the marker row exists', async () => {
    await resetToLegacy();
    await migrateStoredMarkers();
    const afterFirst = { content: await contentRows(), versions: await versionRows() };
    expect(await markerRows()).toBe(1);

    // The marker row is gone, as after a restore of the table: the rewrite itself must be stable.
    await query('DELETE FROM schema_migrations WHERE name = $1', [MARKER_ROW]);
    const again = await migrateStoredMarkers();
    expect(again.changed, 'a second rewrite changed rows').toBe(0);
    expect({ content: await contentRows(), versions: await versionRows() }).toEqual(afterFirst);
    expect(await markerRows()).toBe(1);

    // With the marker row there, old text that appears later is not touched: the run does not happen.
    const late = page('noroom');
    await query(`INSERT INTO page_content (page_id, space_slug, path, body, rev) VALUES ('late-1', $1, 'late/one.md', $2, 1)`, [world.space, late.old]);
    const third = await migrateStoredMarkers();
    expect(third.changed).toBe(0);
    expect((await query<{ body: string }>(`SELECT body FROM page_content WHERE page_id = 'late-1'`))[0].body).toBe(late.old);
    await query(`DELETE FROM page_content WHERE page_id = 'late-1'`);
  });
});
