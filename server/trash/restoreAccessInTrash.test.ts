import { readPageContentRow } from '../content/pageContent.js';
/**
 * A page that page access hides must come back from the trash exactly as hidden as it
 * went in: what happens while the page is in the trash, and permanent deletion. The fixture (the people, the space, the helpers) and the
 * rest of the cases are described in restoreAccess.test.ts; the harness is in
 * restoreAccess.testApp.ts.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { query } from '../db/pool.js';
import * as authorization from '../authorization/store.js';
import { snapshot } from '../authz/replay.js';
import * as storage from '../fixture.js';
import { setUpTrashAccessHarness, tearDownTrashAccessHarness, type TrashAccessHarness } from './restoreAccess.testApp.js';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

// The route plugin records whatever already sits in the machine's real
// data/.trash into the (test) database when it is registered. This suite
// deletes and empties trash items, so it must only ever see its own.
vi.mock('./backfill.js', () => ({ backfillTrashFromDisk: async () => {} }));

describe('a restricted page keeps its restriction through the trash', () => {
  let teardownSchema: TrashAccessHarness['teardownSchema'];
  let app: TrashAccessHarness['app'];
  let owner: TrashAccessHarness['owner'];
  let otherAdmin: TrashAccessHarness['otherAdmin'];
  let editor: TrashAccessHarness['editor'];
  let viewer: TrashAccessHarness['viewer'];
  let grantee: TrashAccessHarness['grantee'];
  let space: TrashAccessHarness['space'];
  let ownerAuth: TrashAccessHarness['ownerAuth'];
  let otherAdminAuth: TrashAccessHarness['otherAdminAuth'];
  let editorAuth: TrashAccessHarness['editorAuth'];
  let viewerAuth: TrashAccessHarness['viewerAuth'];
  let granteeAuth: TrashAccessHarness['granteeAuth'];
  let instAdminAuth: TrashAccessHarness['instAdminAuth'];
  let word: TrashAccessHarness['word'];
  let doc: TrashAccessHarness['doc'];
  let inject: TrashAccessHarness['inject'];
  let restrict: TrashAccessHarness['restrict'];
  let trash: TrashAccessHarness['trash'];
  let restore: TrashAccessHarness['restore'];
  let listTrash: TrashAccessHarness['listTrash'];
  let probe: TrashAccessHarness['probe'];
  let extraSpaces: TrashAccessHarness['extraSpaces'];

  beforeAll(async () => {
    ({ teardownSchema, app, owner, otherAdmin, editor, viewer, grantee, space, ownerAuth, otherAdminAuth, editorAuth, viewerAuth, granteeAuth, instAdminAuth, word, doc, inject, restrict, trash, restore, listTrash, probe, extraSpaces } = await setUpTrashAccessHarness());
  });

  afterAll(async () => {
    await tearDownTrashAccessHarness({ app, space, extraSpaces, teardownSchema });
  });

  describe('while the page is in the trash', () => {
    it('an editor and a viewer see nothing in the trash and can neither restore nor delete it; there is no way to read its content from the trash', async () => {
      const secret = word('intrash');
      const page = await doc('', 'Hidden In Trash', `body ${secret}`);
      await restrict(page.id, ownerAuth);
      const itemId = await trash(page.id);
      const row = (await query<{ trash_path: string }>('SELECT trash_path FROM trash_items WHERE id = $1', [itemId]))[0];

      for (const [who, auth] of [
        ['editor', editorAuth],
        ['viewer', viewerAuth],
        ['grantee', granteeAuth],
      ] as const) {
        const list = await listTrash(auth);
        expect(list.status, who).toBe(200);
        expect(list.items, who).toEqual([]);
        expect(list.body, who).not.toContain('Hidden In Trash');
        expect((await restore(itemId, auth)).statusCode, `${who} restore`).toBe(404);
        expect((await inject('DELETE', `/api/trash/${itemId}`, auth)).statusCode, `${who} delete`).toBe(404);
        // No preview route: the item id answers nothing at all.
        expect((await inject('GET', `/api/trash/${itemId}`, auth)).statusCode, `${who} preview`).toBe(404);
        expect((await inject('GET', `/api/trash/${itemId}/content`, auth)).statusCode, `${who} content`).toBe(404);
        const emptied = await inject('DELETE', `/api/trash?space=${space}`, auth);
        expect((emptied.json() as { removed?: number }).removed ?? 0, `${who} empty`).toBe(0);
      }

      // Nothing happened to it, and nobody reaches it through the page or file routes either.
      expect(await query('SELECT 1 FROM trash_items WHERE id = $1', [itemId])).toHaveLength(1);
      expect((await readPageContentRow(page.id))?.deleted).toBe(true);

      for (const auth of [editorAuth, viewerAuth, ownerAuth]) {
        expect((await inject('GET', `/api/pages/${page.id}`, auth)).statusCode).toBe(404);
        const raw = await inject('GET', `/files/${space}/${encodeURI(page.relPath)}`, auth);
        expect(raw.statusCode).not.toBe(200);
        expect(raw.body).not.toContain(secret);
      }
    });

    // Rule 105: an instance admin reads every page, so the trash list shows them the restricted item. Rule 114: a list writes no audit entry.
    it('an instance admin sees a restricted item by admin read; an entitled person sees its metadata', async () => {
      const page = await doc('', 'Confidential Salaries', 'body');
      await restrict(page.id, ownerAuth);
      const sharedWithAdmin = await doc('', 'Shared With The Other Admin', 'body');
      await restrict(sharedWithAdmin.id, ownerAuth, [{ userId: otherAdmin.id, role: 'viewer' }]);
      const openPage = await doc('', 'Ordinary Notes', 'body');
      const itemId = await trash(page.id);
      const sharedItemId = await trash(sharedWithAdmin.id);
      const openItemId = await trash(openPage.id);

      const adminListed = (await listTrash(instAdminAuth)).items;
      expect(adminListed.find((i) => i.id === itemId)?.title, 'instance admin reads the item by rule 105').toBe('Confidential Salaries');
      expect(adminListed.find((i) => i.id === openItemId)?.title).toBe('Ordinary Notes');
      // A space manager retains read through restrictions (INTENT 21).
      const managed = (await listTrash(otherAdminAuth)).items;
      expect(managed.find(i => i.id === itemId)?.title).toBe('Confidential Salaries');
      expect(managed.find(i => i.id === openItemId)?.title).toBe('Ordinary Notes');
      // The owner and a space manager may read it.
      const mine = (await listTrash(ownerAuth)).items.find((i) => i.id === itemId);
      expect(mine?.title).toBe('Confidential Salaries');
      expect(mine?.origPath).toBe(page.relPath);
      expect(mine?.restricted).toBeUndefined();
      const sharedView = (await listTrash(otherAdminAuth)).items.find((i) => i.id === sharedItemId);
      expect(sharedView?.title).toBe('Shared With The Other Admin');
      expect(sharedView?.restricted).toBeUndefined();
      // Rule 105 covers a page restricted to someone else too.
      expect((await listTrash(instAdminAuth)).items.find((i) => i.id === sharedItemId)?.title).toBe('Shared With The Other Admin');
    });

    it('an admin who may not read the page cannot restore it or obtain its path', async () => {
      const secret = word('adminrestore');
      const page = await doc('', 'Restored By Stranger', `body ${secret}`);
      await restrict(page.id, ownerAuth, [{ userId: grantee.id, role: 'editor' }]);
      const itemId = await trash(page.id);

      const res = await restore(itemId, instAdminAuth);
      expect(res.statusCode).toBe(404);
      expect(res.body).not.toContain('restored-by-stranger');
      expect(await storage.getEntry(page.id)).toBeUndefined();
      expect(await query('SELECT 1 FROM trash_items WHERE id=$1',[itemId])).toHaveLength(1);
    });
  });

  describe('permanent deletion', () => {
    async function trashedRestricted(title: string) {
      const page = await doc('', title, `body ${word('purge')}`);
      await restrict(page.id, ownerAuth, [{ userId: grantee.id, role: 'viewer' }]);
      // Positive control: the probe sees the live page's kernel facts and node row.
      const live = await traces(page.id);
      expect(live.kernel).toBeGreaterThan(0);
      expect(live.liveNodes).toBe(1);
      const itemId = await trash(page.id);
      const row = (await query<{ trash_path: string }>('SELECT trash_path FROM trash_items WHERE id = $1', [itemId]))[0];

      return { page, itemId, trashPath: row.trash_path };
    }

    // Kernel access facts on a resource. The node facts (Space, Folder, Page) count
    // only while the node is live: the kernel keeps a deleted node as a Tombstone,
    // so its id is never reused (INTENT 51) and it answers not found.
    const accessRelations = new Set(['GrantUser', 'GrantGroup', 'GrantAgent', 'RestrictGrant', 'Restricted', 'Published']);
    const nodeRelations = new Set(['Space', 'Folder', 'Page']);

    /** Every place that can hold the page's access: kernel facts, the node table and the trash reader records. */
    async function traces(pageId: string) {
      const nat = await authorization.id('node', pageId);
      const facts = snapshot((await authorization.current()).state);
      const tombstoned = facts.some((f) => f.object === nat && f.relation.$ === 'Tombstone');

      const kernel = facts.filter((f) => (f.object === nat && (accessRelations.has(f.relation.$) || (!tombstoned && nodeRelations.has(f.relation.$))))
        || (f.relation.$ === 'LinkTarget' && f.value === nat)).length;

      const liveNodes = (await query('SELECT 1 FROM authorization_nodes WHERE id=$1 AND NOT deleted', [pageId])).length;
      const items = (await query('SELECT 1 FROM trash_items WHERE page_id=$1', [pageId])).length;
      const readerRecords = (await query('SELECT 1 FROM trash_items WHERE payload::text LIKE $1', [`%${pageId}%`])).length;

      return { kernel, liveNodes, items, readerRecords };
    }

    const noTraces = { kernel: 0, liveNodes: 0, items: 0, readerRecords: 0 };

    /** No trace of the page's access anywhere in the database. */
    async function accessTraces(pageId: string): Promise<number> {
      const t = await traces(pageId);

      return t.kernel + t.liveNodes + t.items + t.readerRecords;
    }

    const exists = async (rel: string) => (await query<{n:string}>('SELECT count(*) AS n FROM page_content WHERE trash_path=$1',[rel]))[0].n !== '0';

    it('deleting one item for good removes the item, its files and the remembered access rules', async () => {
      const { page, itemId, trashPath } = await trashedRestricted('Purge One');
      expect(await accessTraces(page.id)).toBeGreaterThan(0); // the rules are being kept in the trash item
      expect((await inject('DELETE', `/api/trash/${itemId}`, ownerAuth)).statusCode).toBe(200);
      expect(await exists(trashPath)).toBe(false);
      expect(await traces(page.id)).toEqual(noTraces);
      expect((await restore(itemId, ownerAuth)).statusCode).toBe(404);
    });

    it('emptying the trash of the space removes them too', async () => {
      const first = await trashedRestricted('Purge Many 1');
      const second = await trashedRestricted('Purge Many 2');
      const res = await inject('DELETE', `/api/trash?space=${space}`, ownerAuth);
      expect(res.statusCode).toBe(200);

      for (const gone of [first, second]) {
        expect(await exists(gone.trashPath)).toBe(false);
        expect(await traces(gone.page.id)).toEqual(noTraces);
      }
    });

    it('the retention purge removes them too', async () => {
      const { page, itemId, trashPath } = await trashedRestricted('Purge By Age');
      expect((await inject('PUT', '/api/trash/settings', instAdminAuth, { retentionDays: 1 })).statusCode).toBe(200);

      try {
        await query(`UPDATE trash_items SET deleted_at = now() - interval '3 days' WHERE id = $1`, [itemId]);
        await listTrash(ownerAuth); // the purge is lazy: it runs when the list is opened
        expect(await query('SELECT 1 FROM trash_items WHERE id = $1', [itemId])).toHaveLength(0);
        expect(await exists(trashPath)).toBe(false);
        expect(await traces(page.id)).toEqual(noTraces);
      } finally {
        await inject('PUT', '/api/trash/settings', instAdminAuth, { retentionDays: null });
      }
    });
  });
});
