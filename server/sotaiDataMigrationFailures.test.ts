/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, D9, D10 and D13: a failure in the middle of the run, two servers
 * that start together, and a page in the trash. The pages and the database are in sotaiLegacyPages.ts and
 * sotaiLegacyWorld.ts; the first run over the whole legacy state is in sotaiDataMigration.test.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import { isTableParseError, parseTableFile } from '../shared/tables/codec.js';
import { query } from './db/pool.js';
import { migrateStoredMarkers } from './sotaiDataMigration.js';
import { PAGES, page, ydocText } from './sotaiLegacyPages.js';
import { contentOf, markerRows, resetToLegacy, useLegacyWorld, world } from './sotaiLegacyWorld.js';
import { restoreTrashItem } from './trash/service.js';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

useLegacyWorld();

describe('D9: a failure in the middle of the run', () => {
  it('writes no marker row, leaves no body without its snapshot, and the next run completes the work', async () => {
    await resetToLegacy();
    await query(`CREATE OR REPLACE FUNCTION test_block_ydoc_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'injected failure in the Yjs write'; END $$`);
    await query(`CREATE TRIGGER test_block_ydoc BEFORE UPDATE OF ydoc ON page_content FOR EACH ROW WHEN (OLD.page_id = 'q3plan01' AND NEW.ydoc IS DISTINCT FROM OLD.ydoc) EXECUTE FUNCTION test_block_ydoc_write()`);

    try {
      await migrateStoredMarkers().catch(() => undefined);
      expect(await markerRows(), 'the marker row was written after a failure').toBe(0);

      for (const p of PAGES.filter((x) => x.oldYdoc && x.key !== 'pipeline')) {
        const r = await contentOf(p.id);
        expect(ydocText(Buffer.from(r.ydoc_hex as string, 'hex')), `${p.key}: body and snapshot text must agree`).toBe(r.body);
      }
    } finally {
      await query('DROP TRIGGER test_block_ydoc ON page_content');
    }

    await migrateStoredMarkers();
    expect(await markerRows()).toBe(1);

    for (const p of PAGES) expect((await contentOf(p.id)).body, p.key).toBe(p.expected);
    expect(ydocText(Buffer.from((await contentOf('q3plan01')).ydoc_hex as string, 'hex'))).toBe(page('q3').expected);
  });
});

describe('D10: two servers start together', () => {
  it('lets one rewrite, lets the other finish without error, and writes one marker row', async () => {
    await resetToLegacy();
    // Enough rows that the two runs overlap.
    await query(
      `INSERT INTO page_content (page_id, space_slug, path, body, rev) SELECT 'bulk-' || i, $1, 'bulk/' || i || '.md', $2, 1 FROM generate_series(1, 800) AS i`,
      [world.space, page('q3').old]);
    await query(`INSERT INTO page_versions (page_id, rev, body) SELECT 'bulk-' || i, 1, $1 FROM generate_series(1, 800) AS i`, [page('q3').old]);

    try {
      const settled = await Promise.allSettled([migrateStoredMarkers(), migrateStoredMarkers()]);
      expect(settled.map((s) => s.status), JSON.stringify(settled.filter((s) => s.status === 'rejected'))).toEqual(['fulfilled', 'fulfilled']);
      const changed = settled.map((s) => (s as PromiseFulfilledResult<{ changed: number }>).value.changed).sort((a, b) => b - a);
      expect(changed[0], 'one run rewrites').toBeGreaterThan(0);
      expect(changed[1], 'the other run rewrites nothing').toBe(0);
      expect(await markerRows()).toBe(1);

      for (const p of PAGES) expect((await contentOf(p.id)).body, p.key).toBe(p.expected);
      const bulk = await query<{ body: string }>(`SELECT DISTINCT body FROM page_content WHERE page_id LIKE 'bulk-%'`);
      expect(bulk.map((r) => r.body)).toEqual([page('q3').expected]);
    } finally {
      await query(`DELETE FROM page_content WHERE page_id LIKE 'bulk-%'`);
      await query(`DELETE FROM page_versions WHERE page_id LIKE 'bulk-%'`);
    }
  });
});

describe('D13: a page in the trash', () => {
  it('holds the sotai markers after the run and is restored as a data table that parses', async () => {
    const archive = page('archive');
    await resetToLegacy();
    expect((await contentOf(archive.id)).deleted, 'setup: the page is in the trash').toBe(true);
    await migrateStoredMarkers();
    expect((await contentOf(archive.id)).body, 'the trashed body').toBe(archive.expected);
    const [trash] = await query<{ id: string }>('SELECT id FROM trash_items WHERE page_id = $1', [archive.id]);
    const restored = await restoreTrashItem(world.owner, trash.id);
    const [back] = await query<{ body: string; deleted: boolean }>('SELECT body, deleted FROM page_content WHERE page_id = $1', [restored.pageId]);
    expect(back.deleted).toBe(false);
    expect(back.body).toBe(archive.expected);
    const parsed = parseTableFile(back.body);
    expect(isTableParseError(parsed), 'the restored table does not parse').toBe(false);
  });
});

