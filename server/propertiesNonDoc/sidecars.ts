import { readSidecarText, putSidecarText } from '../propsSidecar.js';
import { binaryPage, folder as seedFolder } from '../content/fixture.js';
import * as path from "node:path";
import { expect, it } from "vitest";
import { userViewer } from "../authorization/visibility.js";
import { queryOne } from "../db/pool.js";
import { getPageMetadata } from "../indexV2/read.js";
import { readAppearance } from "../spaceAppearance.js";
import { listPageVersions, readPageVersion } from "../content/history.js";
import { readPageContentRow } from "../content/pageContent.js";
import * as storage from "../fixture.js";
import { renameTag } from "../tags.js";
import { restoreTrashItem, type TrashRow } from "../trash/service.js";
import { editor, get, owner, put, search, slug } from './fixture.js';





export function registerSidecars(): void {


  it('a board: a sidecar created by the first property in its own commit, edited in place, deleted with the last', async () => {
    const board = await storage.createPage({ space: slug, parentPath: '', title: 'Flow', kind: 'board' });
    const entry = (await storage.getEntry(board.id))!;
    const svgBefore = await storage.readCommittedBody(board.id);
    const sidecar = entry.relPath;

    const first = await get(board.id);
    expect(first.body).toMatchObject({ properties: {}, canEdit: true, etag: null, sidecar: `.sotai/${entry.relPath}.props.yaml` });
    expect(await readSidecarText(slug,sidecar)).toBeNull();

    const saved = await put(board.id, { properties: { owner: 'ann', tags: ['arch'] }, etag: null });
    expect(saved.status).toBe(200);
    expect(await readSidecarText(slug,sidecar)).toBe('owner: ann\ntags:\n  - arch\n');
    expect(await storage.readCommittedBody(board.id)).toBe(svgBefore);

    // hand comments survive an edit; the etag is the file's
    await putSidecarText(slug,sidecar,'# set by hand\nowner: ann\ntags:\n  - arch\n');
    const now = await get(board.id);
    expect((await put(board.id, { properties: { owner: 'bob', tags: ['arch'] }, etag: first.body.etag })).status).toBe(409);
    expect((await put(board.id, { properties: { owner: 'bob', tags: ['arch'] }, etag: now.body.etag })).status).toBe(200);
    expect(await readSidecarText(slug,sidecar)).toBe('# set by hand\nowner: bob\ntags:\n  - arch\n');
    expect(await search('tag:arch')).toContain(board.id);
    expect(await search('prop:owner=bob')).toContain(board.id);

    // the sidecar is no page and no file of the space
    expect((await storage.listEntries(slug)).some((e) => e.relPath.includes('.props.yaml'))).toBe(false);
    expect(await queryOne('SELECT 1 FROM space_files WHERE space_slug = $1 AND path LIKE $2', [slug, '%.props.yaml'])).toBeUndefined();
    // the site/PDF settings still read
    await expect(readAppearance(slug)).resolves.toBeTruthy();

    // the last property removed: the file goes (a comment alone is kept — nothing to delete then)
    await putSidecarText(slug,sidecar,'owner: bob\n');
    expect((await put(board.id, { properties: {} })).status).toBe(200);
    expect(await readSidecarText(slug,sidecar)).toBeNull();
    expect(await search('tag:arch')).not.toContain(board.id);
  });


  it('a PDF: the sidecar follows a move and a slug rename, goes to the trash with the page and comes back on restore', async () => {
    await seedFolder(slug,path.posix.join('docs'));
    await binaryPage(slug,'docs/report.pdf',Buffer.from('%PDF-1.4\n%%EOF\n'));
    const id = (await storage.getEntryIdByExactPath(slug, 'docs/report.pdf'))!;
    expect(id).toBeTruthy();
    expect((await put(id, { properties: { reviewed: true, tags: ['finance'] } })).status).toBe(200);
    expect(await readSidecarText(slug,'docs/report.pdf')).toBe('reviewed: true\ntags:\n  - finance\n');

    await seedFolder(slug,path.posix.join('archive'));
    await storage.movePage(id, 'archive');
    expect(await readSidecarText(slug,'docs/report.pdf')).toBeNull(); // emptied folders pruned
    expect(await readSidecarText(slug,'archive/report.pdf')).toBe('reviewed: true\ntags:\n  - finance\n');
    expect((await get(id)).body.properties).toEqual({ reviewed: true, tags: ['finance'] });

    await storage.renamePageSlug(id, 'q3-report');
    const moved = (await storage.getEntry(id))!;
    expect(moved.relPath).toBe('archive/q3-report.pdf');
    expect(await readSidecarText(slug,'archive/q3-report.pdf')).toContain('reviewed: true');
    expect(await search('tag:finance')).toContain(id);

    await storage.deletePage(id, owner.id);
    expect(await readSidecarText(slug,'archive/q3-report.pdf')).toBeNull();
    const row = await queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [id]);
    expect((await readPageContentRow(id))?.properties).toBe('reviewed: true\ntags:\n  - finance\n');
    const restored = await restoreTrashItem(owner, row!.id);
    expect(restored.pageId).not.toBe(id);
    expect((await get(id)).status).toBe(404);
    expect(await readSidecarText(slug,'archive/q3-report.pdf')).toBe('reviewed: true\ntags:\n  - finance\n');
    expect((await get(restored.pageId)).body.properties).toEqual({ reviewed: true, tags: ['finance'] });
  });


  it('a folder moving with its boards takes their sidecars along', async () => {
    const folder = await storage.createPage({ space: slug, parentPath: '', title: 'Area', kind: 'doc' });
    const folderEntry = (await storage.getEntry(folder.id))!;
    const stem = folderEntry.relPath.replace(/\.md$/, '');
    await seedFolder(slug,path.posix.join(stem));
    const board = await storage.createPage({ space: slug, parentPath: stem, title: 'Inner', kind: 'board' });
    const inner = (await storage.getEntry(board.id))!;
    expect((await put(board.id, { properties: { area: 'x' } })).status).toBe(200);
    await seedFolder(slug,path.posix.join('target'));
    await storage.movePage(folder.id, 'target');
    const after = (await storage.getEntry(board.id))!;
    expect(after.relPath).toBe(`target/${inner.relPath}`);
    expect(await readSidecarText(slug,after.relPath)).toBe('area: x\n');
  });





  it('tag rename reaches a table\'s own tags and a board\'s sidecar in the same commit', async () => {
    const table = await storage.createPage({ space: slug, parentPath: '', title: 'Tagged table', kind: 'table' });
    const board = await storage.createPage({ space: slug, parentPath: '', title: 'Tagged board', kind: 'board' });
    expect((await put(table.id, { properties: { tags: ['old-tag'] } })).status).toBe(200);
    expect((await put(board.id, { properties: { tags: ['old-tag', 'keep'] } })).status).toBe(200);
    const tableBefore = (await readPageContentRow(table.id))!;
    const tableVersionsBefore = (await listPageVersions(table.id)).length;
    const boardBefore = (await readPageContentRow(board.id))!;
    const boardVersionsBefore = (await listPageVersions(board.id)).length;
    const result = await renameTag({ space: slug, from: 'old-tag', to: 'new-tag', user: editor, actor: { name: 'Editor', email: 'e@example.com' } });
    expect(result.pagesChanged).toBe(2);
    expect((await get(table.id)).body.properties).toEqual({ tags: ['new-tag'] });
    expect((await get(board.id)).body.properties).toEqual({ tags: ['new-tag', 'keep'] });
    expect(await search('tag:new-tag')).toEqual(expect.arrayContaining([table.id, board.id]));
    // Exactly one new version per changed page, and it holds the committed body
    // (the create's own version is not proof of the rename's write).
    const tableRow = (await readPageContentRow(table.id))!;
    const tableVersions = await listPageVersions(table.id);
    expect(tableRow.rev).toBe(tableBefore.rev + 1);
    expect(tableVersions.length).toBe(tableVersionsBefore + 1);
    expect(tableVersions[0]!.rev).toBe(tableRow.rev);
    expect(await readPageVersion(table.id, tableRow.rev)).toBe(tableRow.body);
    const boardRow = (await readPageContentRow(board.id))!;
    const boardVersions = await listPageVersions(board.id);
    expect(boardRow.rev).toBe(boardBefore.rev + 1);
    expect(boardVersions.length).toBe(boardVersionsBefore + 1);
    expect(boardVersions[0]!.rev).toBe(boardRow.rev);
    expect(await readPageVersion(board.id, boardRow.rev)).toBe(boardRow.body);
  });
}
