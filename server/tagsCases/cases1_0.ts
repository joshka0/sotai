import { expect, it } from "vitest";
import type { RenameTagResult, SpaceTagsResponse } from "../../shared/contracts.js";
import { query } from "../db/pool.js";
import { searchPages } from "../search.js";
import { createPersonalToken } from "../auth/tokens.js";
import { listPageVersions } from "../content/history.js";
import * as storage from "../storage.js";
import { app, before, editor, editorAuth, expectCommittedVersion, outsiderAuth, ownerAuth, read, rename, slug, tagPages, viewerAuth } from './fixture1.js';






export function cases1_0():void {


  // The renames below build on each other, in this order.

  it('lists the pages of a tag and of its children, visible to the caller only; templates and .agent are not listed for an editor', async () => {
    const work = await tagPages('work');
    expect(work.status).toBe(200);
    expect(work.body.tag).toBe('work');
    // readonly.md is restricted, but the editor holds a viewer grant on it; hidden.md, the template and .agent are not theirs to see.
    expect(work.body.pages.map((p) => p.path)).toEqual(['a.md', 'b.md', 'c.md', 'crlf.md', 'd.md', 'readonly.md']);
    expect(work.body.total).toBe(6);
    expect(work.body.pages.find((p) => p.path === 'a.md')!.sources).toEqual(['body']);
    expect(work.body.pages.find((p) => p.path === 'b.md')!.sources).toEqual(['frontmatter']);
    expect(work.body.pages.find((p) => p.path === 'c.md')!.sources).toEqual(['body', 'frontmatter']);

    // The child tag lists only its own pages; the same answer however the tag is spelled in the URL.
    const alpha = await tagPages('work%2Falpha');
    expect(alpha.body.pages.map((p) => p.path)).toEqual(['a.md']);
    expect((await tagPages('work/alpha')).body.pages.map((p) => p.path)).toEqual(['a.md']);
    expect((await tagPages('%23Work%2FAlpha')).body.tag).toBe('work/alpha');
    expect((await tagPages('wor')).body.pages).toEqual([]);

    // The space admin also sees the restricted page they own and .agent; the viewer sees what an editor sees.
    expect((await tagPages('work', ownerAuth)).body.pages.map((p) => p.path)).toEqual(['.agent/notes.md', 'a.md', 'b.md', 'c.md', 'crlf.md', 'd.md', 'hidden.md', 'readonly.md']);
    expect((await tagPages('work', viewerAuth)).body.pages.map((p) => p.path)).toEqual(['a.md', 'b.md', 'c.md', 'crlf.md', 'd.md']);
    expect(work.body.pages.map((p) => p.path)).not.toContain('hidden.md');
  });


  it('pages the tag list: limit and offset, total unchanged', async () => {
    const first = await tagPages('work', editorAuth, '?limit=2');
    expect(first.body.pages.map((p) => p.path)).toEqual(['a.md', 'b.md']);
    expect(first.body.total).toBe(6);
    expect((await tagPages('work', editorAuth, '?limit=2&offset=4')).body.pages.map((p) => p.path)).toEqual(['d.md', 'readonly.md']);
  });


  it('guards: an outsider is refused, a missing space is 404, a path that is not .../pages is 404', async () => {
    expect((await tagPages('work', outsiderAuth)).status).toBe(404);
    const ghost = await app.inject({ method: 'GET', url: '/api/spaces/no-such-space/tags/work/pages', headers: editorAuth });
    expect(ghost.statusCode).toBe(404);
    const notPages = await app.inject({ method: 'GET', url: `/api/spaces/${slug}/tags/work/nonsense`, headers: editorAuth });
    expect(notPages.statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: `/api/spaces/${slug}/tags/work/pages` })).statusCode).toBe(401);
  });


  it('rename is refused for a viewer, an outsider, a read-scope token, a bad body, and for the same tag', async () => {
    expect((await rename('work', 'x', viewerAuth)).statusCode).toBe(403);
    expect((await rename('work', 'x', outsiderAuth)).statusCode).toBe(404);
    const readPat = await createPersonalToken(editor.id, 'read', ['read']);
    const refused = await app.inject({ method: 'POST', url: `/api/spaces/${slug}/tags/rename`, headers: { authorization: `Bearer ${readPat.token}` }, payload: { from: 'work', to: 'x' } });
    expect(refused.statusCode).toBe(403);
    expect((await rename('work', '#x')).statusCode).toBe(400);
    expect((await rename('work', '')).statusCode).toBe(400);
    expect((await rename('work', '123')).statusCode).toBe(400);
    expect((await rename('#Work', 'work')).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/spaces/${slug}/tags/rename`, headers: editorAuth, payload: {} })).statusCode).toBe(400);
    // Nothing happened.
    expect(await read('a.md')).toBe(before['a.md']);
  });


  it('renames #work -> #projects across bodies and front matter: byte-preserving, one commit, skipped pages counted, index rebuilt', async () => {
    const res = await rename('#Work', 'Projects');
    expect(res.statusCode).toBe(200);
    // a, b, c, d, crlf, and the template are changed; readonly (viewer grant) is skipped and counted; hidden (no access) and .agent are untouched and NOT counted.
    expect(res.json<RenameTagResult>()).toEqual({ pagesChanged: 6, pagesSkipped: 1 });

    // Bodies: tokens only.
    expect(await read('a.md')).toBe(
      before['a.md']
        .replace('#Work/Alpha and #work, then #work/alpha/sub: end', '#projects/Alpha and #projects, then #projects/alpha/sub: end')
        .replace('Last line, no trailing newline #work', 'Last line, no trailing newline #projects'),
    );
    expect(await read('a.md')).toContain('`#work in code` and [link #work](https://x.io/#work) and \\#work and C#work.');
    expect(await read('a.md')).toContain('```\n#work in a fence\n```');
    expect((await read('a.md')).endsWith('\n')).toBe(before['a.md'].endsWith('\n')); // the last byte is as it was

    // Front matter: only the tag items change; the rest of the block, comments included, is the same bytes.
    expect(await read('b.md')).toBe(before['b.md'].replace('tags: [Work, ideas]   # kept', 'tags: [projects, ideas]   # kept'));
    expect(await read('c.md')).toBe(
      // labels: (the synonym of tags:) is renamed in place under its own key, never moved.
      before['c.md']
        .replace('  - Work/Beta   # keep this comment\n  - other\nlabels: work\n', '  - projects/Beta   # keep this comment\n  - other\nlabels: projects\n')
        .replace('Body #WORK and #workflow.', 'Body #projects and #workflow.'),
    );
    expect(await read('d.md')).toBe(before['d.md'].replace('tags: "work, personal"', 'tags: "projects, personal"'));
    expect(await read('crlf.md')).toBe(before['crlf.md'].replace('tags: [work]', 'tags: [projects]').replace('Text #work end', 'Text #projects end'));
    expect(await read('_templates/t.md')).toBe(before['_templates/t.md'].replace('#work', '#projects'));

    // Untouched: another tag with the same letters, the pages the caller cannot edit, .agent.
    expect(await read('h.md')).toBe(before['h.md']);
    expect(await read('hidden.md')).toBe(before['hidden.md']);
    expect(await read('readonly.md')).toBe(before['readonly.md']);
    expect(await read('.agent/notes.md')).toBe(before['.agent/notes.md']);

    // Each changed page has a version equal to its committed body.
    for (const rel of ['_templates/t.md', 'a.md', 'b.md', 'c.md', 'crlf.md', 'd.md']) await expectCommittedVersion(rel);

    // The index follows: /tags shows the new tag (children included) and no old one for pages the editor reads; search finds it.
    const tags = (await app.inject({ method: 'GET', url: `/api/spaces/${slug}/tags`, headers: editorAuth })).json<SpaceTagsResponse>().tags;
    expect(tags.find((t) => t.tag === 'projects')?.pages).toBe(5);
    expect(tags.find((t) => t.tag === 'projects/alpha')?.pages).toBe(1);
    expect(tags.find((t) => t.tag === 'projects/beta')?.pages).toBe(1);
    expect(tags.find((t) => t.tag === 'work')?.pages).toBe(1); // readonly.md (hidden.md and .agent are not the editor's to see)
    expect(tags.some((t) => t.tag === 'workflow')).toBe(true);
    expect((await tagPages('projects')).body.pages.map((p) => p.path)).toEqual(['a.md', 'b.md', 'c.md', 'crlf.md', 'd.md']);
    expect((await searchPages('tag:projects/alpha', { userId: editor.id, space: slug })).map((h) => h.path)).toEqual(['a.md']);
    expect((await searchPages('tag:work', { userId: editor.id, space: slug })).map((h) => h.path)).toEqual(['readonly.md']);
    const rows = await query<{ tag: string; source: string }>(`SELECT tag, source FROM page_tags t JOIN pages_index p ON p.id = t.page_id WHERE p.space_slug = $1 AND p.path = 'b.md'`, [slug]);
    expect(rows.map((r) => `${r.tag}:${r.source}`).sort()).toEqual(['ideas:frontmatter', 'projects:frontmatter']);

    // Renaming it again finds nothing: no change, no commit.
    const versionsBefore = (await listPageVersions((await storage.getEntryIdByExactPath(slug, 'a.md'))!)).length;
    const again = await rename('work', 'projects');
    expect(again.json<RenameTagResult>()).toEqual({ pagesChanged: 0, pagesSkipped: 1 });
    expect((await listPageVersions((await storage.getEntryIdByExactPath(slug, 'a.md'))!)).length).toBe(versionsBefore);
  });
}
