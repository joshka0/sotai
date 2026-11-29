import { describe, expect, it } from "vitest";
import { userViewer } from "../authorization/visibility.js";
import { listSpaceTags } from "../indexV2/read.js";
import { as, call, editor, flatten, granted, ok, outsider, slug, tagOf, text, type TagNode } from './fixture.js';

export function registerTags(): void {


  // -------------------------------------------------------------------------
  describe('sotai_list_tags', () => {
    it('lists the tag tree with exact and subtree counts; a read-scoped token is enough', async () => {
      const r = ok<{ tags: TagNode[]; totalTags: number; truncated: boolean }>(await call(as(editor, ['read']), 'sotai_list_tags', { space: slug }));
      expect(r.truncated).toBe(false);
      const work = tagOf(r.tags, 'work')!;
      expect(work.name).toBe('work');
      expect(work.pages).toBe(0); // no page carries `work` itself, only its children
      expect(work.children.map((c) => c.tag)).toEqual(['work/alpha', 'work/beta']);
      // a.md (tags:), b.md (labels:), readonly.md (an editor grant of viewer level) — the restricted secret.md is not counted
      expect(tagOf(r.tags, 'work/alpha')).toMatchObject({ name: 'alpha', pages: 3, total: 3 });
      expect(tagOf(r.tags, 'work/beta')).toMatchObject({ pages: 1, total: 1 });
      expect(work.total).toBe(3 + 0); // a.md, b.md, readonly.md carry a child; a.md carries both children: counted once
      expect(tagOf(r.tags, 'shared')).toMatchObject({ pages: 1, children: [] });
      expect(tagOf(r.tags, 'solo')!.pages).toBe(1);
      // roots are the top-level tags only
      expect(r.tags.map((t) => t.tag)).toEqual(['shared', 'solo', 'work']);
    });

    it('a tag used only on pages the caller cannot open is not listed; the same counts as GET /api/spaces/:space/tags', async () => {
      const asEditor = ok<{ tags: TagNode[] }>(await call(as(editor), 'sotai_list_tags', { space: slug }));
      const names = flatten(asEditor.tags).map((t) => t.tag);

      for (const hidden of ['secretonly', 'secretbody', 'tplonly']) expect(names).not.toContain(hidden);
      expect(JSON.stringify(asEditor)).not.toContain('secret');
      // the exact counts equal the REST list (tags that have pages of their own)
      const rest = await listSpaceTags(slug, userViewer(editor));

      for (const row of rest) expect(tagOf(asEditor.tags, row.tag)!.pages, row.tag).toBe(row.pages);

      const asGranted = ok<{ tags: TagNode[] }>(await call(as(granted), 'sotai_list_tags', { space: slug }));
      expect(tagOf(asGranted.tags, 'secretonly')).toMatchObject({ pages: 1 });
      expect(tagOf(asGranted.tags, 'secretbody')).toMatchObject({ pages: 1 });
      expect(tagOf(asGranted.tags, 'work/alpha')!.pages).toBe(3); // a.md, b.md and secret.md; readonly.md is closed to `granted`
      expect(flatten(asGranted.tags).map((t) => t.tag)).not.toContain('tplonly'); // templates are never content
    });

    it('prefix keeps the tags starting with it (case-insensitive, # ignored); limit truncates and says so', async () => {
      const sub = ok<{ tags: TagNode[]; totalTags: number }>(await call(as(editor), 'sotai_list_tags', { space: slug, prefix: '#Work/' }));
      expect(flatten(sub.tags).map((t) => t.tag)).toEqual(['work/alpha', 'work/beta']);
      expect(sub.tags.map((t) => t.tag)).toEqual(['work/alpha', 'work/beta']); // parent not in the answer: both are roots
      expect(sub.totalTags).toBe(2);

      const cut = ok<{ tags: TagNode[]; totalTags: number; truncated: boolean }>(await call(as(editor), 'sotai_list_tags', { space: slug, limit: 2 }));
      expect(flatten(cut.tags)).toHaveLength(2);
      expect(cut.truncated).toBe(true);
      expect(cut.totalTags).toBe(5); // shared, solo, work, work/alpha, work/beta
      expect(ok<{ tags: TagNode[] }>(await call(as(editor), 'sotai_list_tags', { space: slug, prefix: 'zzz' })).tags).toEqual([]);
    });

    it('refuses a space the caller is not a member of as "not found"', async () => {
      const r = await call(as(outsider), 'sotai_list_tags', { space: slug });
      expect(r.isError).toBe(true);
      expect(text(r)).toBe('space not found');
      expect((await call(as(editor), 'sotai_list_tags', { space: 'no-such-space' })).isError).toBe(true);
    });
  });
}
