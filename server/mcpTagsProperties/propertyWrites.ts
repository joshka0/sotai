import { readSidecarText } from '../propsSidecar.js';
import { describe, expect, it, vi } from "vitest";
import { query } from "../db/pool.js";
import { mergePropertyPatch } from "../properties.js";
import * as storage from "../fixture.js";
import { as, call, editor, granted, ids, ok, outsider, read, slug, text, viewer } from './fixture.js';

export function registerPropertyWrites(): void {


  // -------------------------------------------------------------------------
  describe('sotai_set_page_properties', () => {
    it('whole-map mode: replaces the map like the properties API, returns the properties and the new etag', async () => {
      const r = ok<{ id: string; written: boolean; changedKeys: string[]; etag: string; properties: Record<string, unknown>; foreign: string[]; readOnly: string[] }>(
        await call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: { owner: 'ann', status: 'published', due: '2026-10-01', tags: ['work/alpha', 'shared'], reviewed: true } }),
      );

      expect(r.id).toBe(ids['a.md']);
      expect(r.written).toBe(true);
      expect(r.changedKeys).toEqual(['reviewed']); // everything else was already as asked: left byte for byte
      expect(r.properties).toMatchObject({ owner: 'ann', reviewed: true, due: '2026-10-01', tags: ['work/alpha', 'shared'] });
      expect(r.readOnly).toEqual(['id']);
      expect(r.etag).toMatch(/^[0-9a-f]{40}$/);
      const file = await read('a.md');
      expect(file).toContain('reviewed: true');
      expect(file).toContain('due: 2026-10-01\n'); // unquoted, as it was
      expect(file).toContain('# Alpha\n\nBody #work/beta and #shared here.\n'); // the body is untouched

      // sending the same map again writes nothing
      const again = ok<{ written: boolean; changedKeys: string[]; etag: string }>(
        await call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: r.properties }),
      );

      expect(again).toMatchObject({ written: false, changedKeys: [], etag: r.etag });
    });

    it('whole-map mode removes the keys left out and null; a foreign Sotai value stays unless named', async () => {
      const r = ok<{ properties: Record<string, unknown>; foreign: string[]; changedKeys: string[] }>(
        await call(as(editor), 'sotai_set_page_properties', { id: ids['c.md'], properties: { team: 'core' } }),
      );

      expect(r.properties).toEqual(expect.objectContaining({ team: 'core', status: 'deprecated' })); // `status: deprecated` is not Sotai's: kept
      expect(r.properties).not.toHaveProperty('owner');
      expect(r.foreign).toEqual(['status']);
      expect(r.changedKeys.sort()).toEqual(['owner', 'team']);
      // naming the foreign key replaces it; `null` on an ordinary key writes an empty property (as the properties API does), omitting removes
      const named = ok<{ properties: Record<string, unknown> }>(await call(as(editor), 'sotai_set_page_properties', { id: ids['c.md'], properties: { team: null, status: 'draft' } }));
      expect(named.properties).toEqual(expect.objectContaining({ status: 'draft', team: null }));
      const omitted = ok<{ properties: Record<string, unknown> }>(await call(as(editor), 'sotai_set_page_properties', { id: ids['c.md'], properties: { status: 'draft' } }));
      expect(omitted.properties).not.toHaveProperty('team');
    });

    it('merge mode: only the given keys change, null removes a key, the rest stays (labels: included)', async () => {
      const set = ok<{ properties: Record<string, unknown>; changedKeys: string[] }>(
        await call(as(editor), 'sotai_set_page_properties', { id: ids['b.md'], properties: { priority: 2 }, merge: true }),
      );

      expect(set.changedKeys).toEqual(['priority']);
      expect(set.properties).toMatchObject({ priority: 2, owner: 'bob', labels: ['work/alpha'] });
      // tags on a page whose only list is `labels:` edits that list in place instead of adding a `tags:` next to it
      const tags = ok<{ properties: Record<string, unknown> }>(await call(as(editor), 'sotai_set_page_properties', { id: ids['b.md'], properties: { tags: ['work/alpha', 'extra'] }, merge: true }));
      expect(tags.properties).toMatchObject({ labels: ['work/alpha', 'extra'] });
      expect(tags.properties).not.toHaveProperty('tags');
      expect(await read('b.md')).toContain('labels:');
      const removed = ok<{ properties: Record<string, unknown>; changedKeys: string[] }>(await call(as(editor), 'sotai_set_page_properties', { id: ids['b.md'], properties: { priority: null }, merge: true }));
      expect(removed.changedKeys).toEqual(['priority']);
      expect(removed.properties).not.toHaveProperty('priority');
      expect(removed.properties).toMatchObject({ owner: 'bob' });
      // a document's id cannot be changed or removed, in either mode
      const noId = await call(as(editor), 'sotai_set_page_properties', { id: ids['b.md'], properties: { id: null }, merge: true });
      expect(noId.isError).toBe(true);
      expect(text(noId)).toContain('id cannot be changed');
      expect((await call(as(editor), 'sotai_set_page_properties', { id: ids['b.md'], properties: { id: 'OTHER' } })).isError).toBe(true);
    });

    it('mergePropertyPatch (pure): the patch on top of the current map', () => {
      const current = { owner: 'ann', tags: ['a'], status: 'deprecated' };
      expect(mergePropertyPatch('doc', current, { owner: null, due: '2026-01-01' })).toEqual({ tags: ['a'], status: 'deprecated', due: '2026-01-01' });
      expect(mergePropertyPatch('doc', { labels: ['x'] }, { tags: ['y'] })).toEqual({ tags: ['y'] });
      expect(mergePropertyPatch('doc', { labels: ['x'], tags: ['z'] }, { tags: ['y'] })).toEqual({ labels: ['x'], tags: ['y'] });
      expect(mergePropertyPatch('board', { id: 'plain key' }, { id: 'new' })).toEqual({ id: 'new' }); // no Sotai keys on a sidecar
      expect(() => mergePropertyPatch('doc', { id: 'A' }, { id: 'B' })).toThrow('id cannot be changed');
    });

    it('a stale etag is refused with the current etag and properties; the returned etag works; merge mode guards itself', async () => {
      const first = ok<{ etag: string }>(await call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: { stage: 'one' }, merge: true }));
      const second = ok<{ etag: string }>(await call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: { stage: 'two' }, merge: true, etag: first.etag }));
      expect(second.etag).not.toBe(first.etag);

      const stale = await call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: { stage: 'three' }, merge: true, etag: first.etag });
      expect(stale.isError).toBe(true);
      expect(text(stale)).toContain(`current etag: ${second.etag}`);
      expect(text(stale)).toContain('"stage":"two"');
      const staleWhole = await call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: { stage: 'three' }, etag: first.etag });
      expect(staleWhole.isError).toBe(true);
      expect(text(staleWhole)).toContain(`current etag: ${second.etag}`);
      expect(await read('a.md')).toContain('stage: two');

      // concurrent merges without an etag all land (each re-reads on a conflict)
      await Promise.all(['k1', 'k2', 'k3'].map((k) => call(as(editor), 'sotai_set_page_properties', { id: ids['a.md'], properties: { [k]: k }, merge: true })));
      const file = await read('a.md');

      for (const k of ['k1', 'k2', 'k3']) expect(file).toContain(`${k}: ${k}`);
    });

    it('works for every page kind: table (reserved keys refused), board / pdf / base (sidecar)', async () => {
      // data table: own keys next to the reserved ones, which are refused in both modes (null too)
      const table = ok<{ properties: Record<string, unknown> }>(await call(as(editor), 'sotai_set_page_properties', { id: ids.table, properties: { owner: 'ann' }, merge: true }));
      expect(table.properties).toEqual({ owner: 'ann' });

      for (const args of [{ properties: { columns: [] } }, { properties: { columns: null }, merge: true }, { properties: { sotai: 'doc' }, merge: true }]) {
        const refused = await call(as(editor), 'sotai_set_page_properties', { id: ids.table, ...args });
        expect(refused.isError).toBe(true);
        expect(text(refused)).toContain('reserved');
      }

      expect((await storage.readFreshTableDoc(ids.table)).columns).toBeTruthy();

      // sidecar kinds
      const board = await storage.createPage({ space: slug, parentPath: '', title: 'Sketch', kind: 'board' });

      for (const [id, rel] of [[board.id, (await storage.requireEntry(board.id)).relPath], [ids['a.pdf'], 'a.pdf'], [ids['Tasks.base'], 'Tasks.base']] as const) {
        const r = ok<{ properties: Record<string, unknown>; etag: string }>(await call(as(editor), 'sotai_set_page_properties', { id, properties: { reviewer: 'ann', tags: ['sidecar'] }, merge: true }));
        expect(r.properties, rel).toEqual({ reviewer: 'ann', tags: ['sidecar'] });
        expect(await readSidecarText(slug,rel), rel).toContain('reviewer: ann');
        // whole-map: replaces
        const whole = ok<{ properties: Record<string, unknown> }>(await call(as(editor), 'sotai_set_page_properties', { id, properties: { reviewer: 'bob' }, etag: r.etag }));
        expect(whole.properties, rel).toEqual({ reviewer: 'bob' });
      }

      // the properties of a sidecar page show up in sotai_list_properties
      const listed = ok<{ properties: Array<{ key: string; pages: number }> }>(await call(as(editor), 'sotai_list_properties', { space: slug }));
      expect(listed.properties.find((p) => p.key === 'reviewer')!.pages).toBe(3);
    });

    it('gates: write scope, editor role on the page, the page ACL, unknown page', async () => {
      const readOnly = await call(as(editor, ['read']), 'sotai_set_page_properties', { id: ids['a.md'], properties: { x: 1 }, merge: true });
      expect(readOnly.isError).toBe(true);
      expect(text(readOnly)).toContain('write scope');
      const asViewer = await call(as(viewer), 'sotai_set_page_properties', { id: ids['a.md'], properties: { x: 1 }, merge: true });
      expect(asViewer.isError).toBe(true);
      expect(text(asViewer)).toContain('requires editor+');
      // a closed page does not exist for the editor; a viewer grant on a restricted page does not allow an edit
      expect(text(await call(as(editor), 'sotai_set_page_properties', { id: ids['secret.md'], properties: { x: 1 }, merge: true }))).toBe('page not found');
      const grantedViewer = await call(as(editor), 'sotai_set_page_properties', { id: ids['readonly.md'], properties: { x: 1 }, merge: true });
      expect(grantedViewer.isError).toBe(true);
      expect(await read('secret.md')).not.toContain('x: 1');
      expect(await read('readonly.md')).not.toContain('x: 1');
      expect(text(await call(as(outsider), 'sotai_set_page_properties', { id: ids['a.md'], properties: { x: 1 } }))).toBe('page not found');
      expect(text(await call(as(editor), 'sotai_set_page_properties', { id: 'NOPE', properties: { x: 1 } }))).toBe('page not found');
      // a grant holder edits the closed page
      expect(ok<{ properties: Record<string, unknown> }>(await call(as(granted), 'sotai_set_page_properties', { id: ids['secret.md'], properties: { reviewed: 'yes' }, merge: true })).properties).toMatchObject({ clearance: 'top', reviewed: 'yes' });
    });

    it('records the audit row of a change with the tool name', async () => {
      await call(as(editor), 'sotai_set_page_properties', { id: ids['c.md'], properties: { audited: 1 }, merge: true });
      // the audit row is written without being awaited
      await vi.waitFor(async () => {
        const rows = await query<{ meta: { keys: string[]; source: string; tool: string } }>(`SELECT meta FROM audit_log WHERE action = 'page.properties' AND target = $1 ORDER BY id DESC LIMIT 1`, [ids['c.md']]);
        expect(rows[0]!.meta).toMatchObject({ keys: ['audited'], source: 'mcp', tool: 'sotai_set_page_properties' });
      });
    });
  });
}
