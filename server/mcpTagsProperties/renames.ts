import { describe, expect, it, vi } from "vitest";
import { query } from "../db/pool.js";
import { as, call, editor, expectCommittedVersion, granted, ok, outsider, owner, read, slug, tagOf, text, type TagNode, viewer } from './fixture.js';

export function registerRenames(): void {


  // -------------------------------------------------------------------------
  // Last: these rewrite the tags the tests above counted.
  describe('sotai_rename_tag', () => {
    it('is refused for a read-scoped token, a viewer and a stranger; bad names are errors', async () => {
      const readOnly = await call(as(editor, ['read']), 'sotai_rename_tag', { space: slug, from: 'work/alpha', to: 'project/alpha' });
      expect(readOnly.isError).toBe(true);
      expect(text(readOnly)).toContain('write scope');
      expect(text(await call(as(viewer), 'sotai_rename_tag', { space: slug, from: 'work/alpha', to: 'project/alpha' }))).toContain('requires editor+');
      expect(text(await call(as(outsider), 'sotai_rename_tag', { space: slug, from: 'work/alpha', to: 'project/alpha' }))).toBe('space not found');

      for (const [from, to] of [['work/alpha', 'work/alpha'], ['#Work/Alpha', 'work/alpha'], ['work/alpha', ''], ['work/alpha', '123'], ['work/alpha', '#fff'], ['', 'x']]) {
        expect((await call(as(editor), 'sotai_rename_tag', { space: slug, from, to })).isError, `${from} -> ${to}`).toBe(true);
      }

      expect(await read('a.md')).toContain('work/alpha');
    });

    it('renames across bodies, tags:, labels: and the closed pages the caller may edit; counts the skipped; one commit by the token\'s user', async () => {
      const r = ok<{ from: string; to: string; pagesChanged: number; pagesSkipped: number }>(
        await call(as(editor), 'sotai_rename_tag', { space: slug, from: '#Work/Alpha', to: 'project/alpha' }),
      );

      expect(r.from).toBe('work/alpha');
      expect(r.to).toBe('project/alpha');
      // a.md (tags:), b.md (labels:) changed; readonly.md (viewer grant: can open, cannot edit) is skipped and counted;
      // secret.md (closed to the editor) is untouched and NOT counted — a count would reveal that it exists
      expect(r.pagesChanged).toBe(2);
      expect(r.pagesSkipped).toBe(1);
      expect(await read('a.md')).toContain('tags: [project/alpha, shared]');
      expect(await read('a.md')).toContain('#work/beta'); // another tag: untouched
      const b = await read('b.md');
      expect(b).toContain('labels:');
      expect(b).toContain('project/alpha');
      expect(b).not.toContain('work/alpha');
      expect(await read('readonly.md')).toContain('work/alpha');
      expect(await read('secret.md')).toContain('work/alpha');

      await expectCommittedVersion('a.md');
      await expectCommittedVersion('b.md');
      await vi.waitFor(async () => {
        const audit = await query<{ meta: { from: string; to: string; pagesChanged: number; tool: string } }>(`SELECT meta FROM audit_log WHERE action = 'space.tag_rename' AND target = $1 ORDER BY id DESC LIMIT 1`, [slug]);
        expect(audit[0]!.meta).toMatchObject({ from: 'work/alpha', to: 'project/alpha', pagesChanged: 2, tool: 'sotai_rename_tag' });
      });

      // the tree follows
      const tree = ok<{ tags: TagNode[] }>(await call(as(editor), 'sotai_list_tags', { space: slug }));
      expect(tagOf(tree.tags, 'project/alpha')!.pages).toBe(2);
      expect(tagOf(tree.tags, 'work/alpha')!.pages).toBe(1); // readonly.md still carries it
    });

    it('a grant holder renames the closed page too; renaming again finds nothing and commits nothing', async () => {
      const r = ok<{ pagesChanged: number; pagesSkipped: number }>(await call(as(granted), 'sotai_rename_tag', { space: slug, from: 'work/alpha', to: 'project/alpha' }));
      expect(r).toEqual({ from: 'work/alpha', to: 'project/alpha', pagesChanged: 1, pagesSkipped: 0 }); // secret.md changed; readonly.md is closed to `granted`: untouched and not counted
      expect(await read('secret.md')).toContain('project/alpha');
      const again = ok<{ pagesChanged: number }>(await call(as(owner), 'sotai_rename_tag', { space: slug, from: 'work/alpha', to: 'project/alpha' }));
      expect(again.pagesChanged).toBe(1); // the owner (space admin) can edit readonly.md
      await expectCommittedVersion('readonly.md');
      const none = ok<{ pagesChanged: number; pagesSkipped: number }>(await call(as(owner), 'sotai_rename_tag', { space: slug, from: 'work/alpha', to: 'project/alpha' }));
      expect(none).toMatchObject({ pagesChanged: 0, pagesSkipped: 0 });
    });
  });
}
