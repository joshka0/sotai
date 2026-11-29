import { createRequire } from "node:module";
import { expect, it } from "vitest";
import * as Y from "yjs";
import type { RenameTagResult } from "../../shared/contracts.js";
import * as collab from "../collab.js";
import { query } from "../db/pool.js";
import * as storage from "../fixture.js";
import { createPersonalToken } from "../auth/tokens.js";
import { app, before, editor, expectCommittedVersion, ownerAuth, read, rename, slug, tagPages } from './fixture1.js';







export function cases1_1():void {


  it('a space admin also renames in .agent and in restricted pages they own; the audit trail records the rename', async () => {
    const res = await rename('work', 'projects', ownerAuth);
    expect(res.json<RenameTagResult>()).toEqual({ pagesChanged: 3, pagesSkipped: 0 });
    expect(await read('.agent/notes.md')).toBe(before['.agent/notes.md'].replace('#work', '#projects'));
    expect(await read('hidden.md')).toBe(before['hidden.md'].replace('#work', '#projects'));
    expect(await read('readonly.md')).toBe(before['readonly.md'].replace('#work', '#projects'));

    for (const rel of ['.agent/notes.md', 'hidden.md', 'readonly.md']) await expectCommittedVersion(rel);
    await new Promise((resolve) => setTimeout(resolve, 100)); // the audit write is fire-and-forget
    const audit = await query<{ meta: { from: string; to: string; pagesChanged: number } }>(`SELECT meta FROM audit_log WHERE action = 'space.tag_rename' AND target = $1 ORDER BY id`, [slug]);
    expect(audit.map((a) => a.meta)).toEqual([
      { from: 'work', to: 'projects', pagesChanged: 6 },
      { from: 'work', to: 'projects', pagesChanged: 0 },
      { from: 'work', to: 'projects', pagesChanged: 3 },
    ]);
  });


  it('a hierarchical rename moves a subtree: projects/alpha -> archive/alpha, children follow, the parent stays', async () => {
    const res = await rename('projects/alpha', 'archive/alpha');
    expect(res.json<RenameTagResult>().pagesChanged).toBe(1);
    const a = await read('a.md');
    expect(a).toContain('Intro #archive/alpha and #projects, then #archive/alpha/sub: end.');
    expect((await tagPages('archive')).body.pages.map((p) => p.path)).toEqual(['a.md']);
    expect((await tagPages('projects')).body.pages.map((p) => p.path)).toContain('a.md');
  });


  it('a page whose front matter has labels: is renamed in place under labels:; tags: and labels: each keep their own key; a page without the tag is left alone', async () => {
    const files = ['lab1.md', 'lab2.md', 'lab3.md', 'lab4.md', 'lab5.md'];
    const snapshot: Record<string, string> = {};

    for (const rel of files) snapshot[rel] = await read(rel);
    const res = await rename('legacy', 'modern');
    expect(res.json<RenameTagResult>()).toEqual({ pagesChanged: 4, pagesSkipped: 0 });

    expect(await read('lab1.md')).toBe(snapshot['lab1.md'].replace('labels: [Legacy, keepme]', 'labels: [modern, keepme]'));
    expect(await read('lab2.md')).toBe(
      snapshot['lab2.md'].replace('labels:\n  - Legacy/Sub   # why\n  - other', 'labels:\n  - modern/Sub   # why\n  - other').replace('Body #legacy here.', 'Body #modern here.'),
    );
    expect(await read('lab3.md')).toBe(snapshot['lab3.md'].replace('tags: [keepme, Legacy]\nlabels: [Legacy, Legacy/new, other]\n', 'tags: [keepme, modern]\nlabels: [modern, modern/new, other]\n'));
    expect(await read('lab4.md')).toBe(snapshot['lab4.md'].replace('tags: [legacy]\n', 'tags: [modern]\n'));
    expect(await read('lab5.md')).toBe(snapshot['lab5.md']);

    // The four changed pages have a version equal to their committed body.
    for (const rel of ['lab1.md', 'lab2.md', 'lab3.md', 'lab4.md']) await expectCommittedVersion(rel);
    expect((await tagPages('modern')).body.pages.map((p) => p.path).sort()).toEqual(['lab1.md', 'lab2.md', 'lab3.md', 'lab4.md']); // listed by title
    expect((await tagPages('legacy')).body.pages).toEqual([]);
    const rows = await query<{ tag: string }>(`SELECT t.tag FROM page_tags t JOIN pages_index p ON p.id = t.page_id WHERE p.space_slug = $1 AND p.path = 'lab3.md' ORDER BY t.tag`, [slug]);
    expect(rows.map((r) => r.tag)).toEqual(['keepme', 'modern', 'modern/new', 'other']);
  });


  it('works for tags in any script: listing by an encoded Cyrillic tag, and a rename that keeps the case after the prefix', async () => {
    const listed = await tagPages(encodeURIComponent('Проєкт'));
    expect(listed.status).toBe(200);
    expect(listed.body.tag).toBe('проєкт');
    expect(listed.body.pages.map((p) => p.path)).toEqual(['uk.md']);
    expect((await tagPages(encodeURIComponent('проєкт/альфа'))).body.pages.map((p) => p.path)).toEqual(['uk.md']);

    const before = await read('uk.md');
    const res = await rename('проєкт', 'проєкти');
    expect(res.json<RenameTagResult>()).toEqual({ pagesChanged: 1, pagesSkipped: 0 });
    expect(await read('uk.md')).toBe(before.replace('#Проєкт/Альфа і #проєкт тут', '#проєкти/Альфа і #проєкти тут'));
    expect(await read('uk.md')).toContain('#проєктний — інший тег');
  });


  it('a page open in a live room is renamed through the room: what was just typed is kept, the file and the commit follow', async () => {
    const id = (await storage.getEntryIdByExactPath(slug, 'live.md'))!;
    const liveDocs = (createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> }).docs;
    const ydoc = new Y.Doc();
    await collab.bindState(id, ydoc);
    liveDocs.set(id, ydoc);

    try {
      const ytext = ydoc.getText('content');
      ytext.insert(ytext.length, '\nTyped just now #liveword/typed\n'); // in the room, not yet on disk
      expect(collab.isDocLive(id)).toBe(true);
      const res = await rename('liveword', 'lw');
      expect(res.json<RenameTagResult>()).toEqual({ pagesChanged: 1, pagesSkipped: 0 });
      expect(ytext.toString()).toContain('Text #lw and more #lw/sub');
      expect(ytext.toString()).toContain('Typed just now #lw/typed');
      const file = await read('live.md');
      expect(file).toContain('tags: [lw]');
      expect(file).toContain('Text #lw and more #lw/sub');
      expect(file).toContain('Typed just now #lw/typed');
      expect(file).toContain('Typed just now #lw/typed');
      expect((await tagPages('lw')).body.pages.map((p) => p.path)).toEqual(['live.md']);
    } finally {
      liveDocs.delete(id);
      ydoc.destroy();
    }
  });


  it('a write-scope token may rename; a rename that finds nothing changes nothing', async () => {
    const writePat = await createPersonalToken(editor.id, 'write', ['read', 'write']);
    const res = await app.inject({ method: 'POST', url: `/api/spaces/${slug}/tags/rename`, headers: { authorization: `Bearer ${writePat.token}` }, payload: { from: 'nothing-here', to: 'x' } });
    expect(res.statusCode).toBe(200);
    expect(res.json<RenameTagResult>()).toEqual({ pagesChanged: 0, pagesSkipped: 0 });
  });
}
