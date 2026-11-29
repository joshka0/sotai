import * as path from "node:path";
import { describe, expect, it } from "vitest";
import * as storage from "../fixture.js";
import { as, call, editor, granted, ids, ok, outsider, read, slug, text, viewer } from './fixture.js';

export function registerBases(): void {


  // -------------------------------------------------------------------------
  describe('sotai_save_base', () => {
    const YAML = 'filters:\n  and:\n    - file.ext == "md"\nx-custom:\n  keep: me\nviews:\n  - type: table\n    name: Owners\n    order: [file.name, owner]\n';

    type Saved = { id: string; space: string; path: string; created: boolean; written: boolean; etag: string; warnings: string[]; preview: { view: string | null; columns: Array<{ id: string }>; rows: Array<{ path: string }>; total: number } };

    let createdId: string;
    let etag: string;

    it('creates a base at a path: the YAML is stored as written, unknown keys included; the preview is the first view', async () => {
      const r = ok<Saved>(await call(as(editor), 'sotai_save_base', { space: slug, path: 'views/owners.base', yaml: YAML }));
      expect(r).toMatchObject({ space: slug, path: 'views/owners.base', created: true, written: true });
      expect(r.etag).toMatch(/^[0-9a-f]{40}$/);
      createdId = r.id;
      etag = r.etag;
      expect(await read('views/owners.base')).toBe(YAML);
      const entry = (await storage.getEntry(createdId))!;
      expect(entry.kind).toBe('base');
      expect(r.preview.view).toBe('Owners');
      expect(r.preview.columns.map((c) => c.id)).toContain('owner');
      // the preview is what sotai_query_base answers, capped at 10 rows; a closed page is not in it for this caller
      const rows = r.preview.rows.map((x) => x.path);
      expect(rows).toEqual(expect.arrayContaining(['a.md', 'b.md', 'c.md']));
      expect(rows).not.toContain('secret.md');
      expect(rows).not.toContain('_templates/t.md');
      expect(rows.length).toBeLessThanOrEqual(10);
      const viaQuery = ok<{ total: number }>(await call(as(editor), 'sotai_query_base', { id: createdId }));
      expect(viaQuery.total).toBe(r.preview.total);
      // the grant holder's preview does include the closed page
      expect(ok<Saved>(await call(as(granted), 'sotai_save_base', { space: slug, id: createdId, yaml: YAML })).preview.rows.map((x) => x.path)).toContain('secret.md');
    });

    it('creates one commit-worthy change: a single file written, folders created', async () => {
      const r = ok<Saved>(await call(as(editor), 'sotai_save_base', { space: slug, path: 'deep/er/folder/x.base', yaml: 'views:\n  - type: table\n    name: T\n' }));
      expect(r.path).toBe('deep/er/folder/x.base');
      expect(await storage.readCommittedBody(r.id)).toContain('name: T');
    });

    it('updates by id: etag-guarded, written false when nothing changes, 409 carries the current etag', async () => {
      const next = YAML.replace('Owners', 'People');
      const same = ok<Saved>(await call(as(editor), 'sotai_save_base', { space: slug, id: createdId, yaml: YAML, etag }));
      expect(same).toMatchObject({ created: false, written: false, etag });

      const updated = ok<Saved>(await call(as(editor), 'sotai_save_base', { space: slug, id: createdId, yaml: next, etag }));
      expect(updated).toMatchObject({ id: createdId, created: false, written: true, path: 'views/owners.base' });
      expect(updated.etag).not.toBe(etag);
      expect(updated.preview.view).toBe('People');
      expect(await read('views/owners.base')).toBe(next);

      const stale = await call(as(editor), 'sotai_save_base', { space: slug, id: createdId, yaml: YAML, etag });
      expect(stale.isError).toBe(true);
      expect(text(stale)).toContain(`current etag: ${updated.etag}`);
      expect(await read('views/owners.base')).toBe(next);
      // without an etag the write goes through
      expect(ok<Saved>(await call(as(editor), 'sotai_save_base', { space: slug, id: createdId, yaml: YAML })).written).toBe(true);
    });

    it('invalid YAML comes back as an error with the line number and writes nothing', async () => {
      const bad = 'views:\n  - type: table\n   name: x\n';
      const created = await call(as(editor), 'sotai_save_base', { space: slug, path: 'views/bad.base', yaml: bad });
      expect(created.isError).toBe(true);
      expect(text(created)).toMatch(/not a valid base: .*\(line \d+\)/);
      await expect(read('views/bad.base')).rejects.toThrow();
      const before = await read('views/owners.base');
      const updated = await call(as(editor), 'sotai_save_base', { space: slug, id: createdId, yaml: bad });
      expect(updated.isError).toBe(true);
      expect(text(updated)).toMatch(/\(line \d+\)/);
      expect(await read('views/owners.base')).toBe(before);
      // a YAML list is not a base either
      expect((await call(as(editor), 'sotai_save_base', { space: slug, path: 'views/list.base', yaml: '- a\n- b\n' })).isError).toBe(true);
    });

    it('leniently read parts are reported as warnings and kept as written', async () => {
      const odd = 'views:\n  - type: table\n    name: Odd\n    filters: 12\nfilters:\n  nope: [1]\n';
      const r = ok<Saved>(await call(as(editor), 'sotai_save_base', { space: slug, path: 'views/odd.base', yaml: odd }));
      expect(r.warnings.length).toBeGreaterThan(0);
      expect(await read('views/odd.base')).toBe(odd);
    });

    it('refuses: a path that exists, a bad path, both or neither of path and id, a non-base id, another space, scope and roles', async () => {
      const exists = await call(as(editor), 'sotai_save_base', { space: slug, path: 'views/owners.base', yaml: YAML });
      expect(exists.isError).toBe(true);
      expect(text(exists)).toContain('already exists');

      for (const p of ['views/notes.md', 'views/.base', '../escape.base', '/abs/../../x.base']) expect((await call(as(editor), 'sotai_save_base', { space: slug, path: p, yaml: YAML })).isError, p).toBe(true);
      expect(text(await call(as(editor), 'sotai_save_base', { space: slug, yaml: YAML }))).toContain('exactly one of path');
      expect(text(await call(as(editor), 'sotai_save_base', { space: slug, path: 'x.base', id: createdId, yaml: YAML }))).toContain('exactly one of path');
      expect(text(await call(as(editor), 'sotai_save_base', { space: slug, path: 'x.base', etag: 'abc', yaml: YAML }))).toContain('etag only applies');
      expect(text(await call(as(editor), 'sotai_save_base', { space: slug, id: ids['a.md'], yaml: YAML }))).toContain('not a base');
      expect((await call(as(editor), 'sotai_save_base', { space: 'other-space', id: createdId, yaml: YAML })).isError).toBe(true);

      expect(text(await call(as(editor, ['read']), 'sotai_save_base', { space: slug, path: 'ro.base', yaml: YAML }))).toContain('write scope');
      expect(text(await call(as(viewer), 'sotai_save_base', { space: slug, path: 'v.base', yaml: YAML }))).toContain('requires editor+');
      expect(text(await call(as(viewer), 'sotai_save_base', { space: slug, id: createdId, yaml: YAML }))).toContain('requires editor+');
      expect(text(await call(as(outsider), 'sotai_save_base', { space: slug, path: 'o.base', yaml: YAML }))).toBe('space not found');
      expect(text(await call(as(outsider), 'sotai_save_base', { space: slug, id: createdId, yaml: YAML }))).toBe('page not found');
      await expect(read('ro.base')).rejects.toThrow();
    });

    it('the .agent folder is admin-only', async () => {
      const r = await call(as(editor), 'sotai_save_base', { space: slug, path: '.agent/rules.base', yaml: YAML });
      expect(r.isError).toBe(true);
      expect(text(r)).toContain('.agent');
    });
  });
}
