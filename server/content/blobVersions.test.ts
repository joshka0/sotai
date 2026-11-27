import { afterAll, beforeAll, expect, it } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import * as fixture from '../fixture.js';
import { readPageContentRow } from './pageContent.js';
import { listPageVersions } from './history.js';
import { restoreVersion } from './restoreVersion.js';
import { restoreFilePageVersion } from '../filePages.js';
import { putSidecarText } from '../propsSidecar.js';

let cleanup: () => Promise<void>;

beforeAll(async () => {cleanup=await setUpTestSchema();});

afterAll(async () => {await cleanup();});

it.each(['board','base','pdf'] as const)('a %s version restores its property text with the body',async kind => {
  const space=await fixture.createSpace(`Version properties ${kind} ${Date.now()}`,null);

  try {
    const page=kind==='pdf'
      ? await fixture.uploadFilePage(space.slug,'','report.pdf','.pdf',Buffer.from('%PDF-1.4\n%%EOF\n'))
      : await fixture.createPage({space:space.slug,parentPath:'',title:'Original',kind});

    const initial=(await listPageVersions(page.id))[0];
    await putSidecarText(space.slug,page.path,'owner: ann # retain comment\n');
    const before=(await readPageContentRow(page.id))!;
    expect(before.properties).toContain('owner: ann');

    if(kind==='pdf') await restoreFilePageVersion(page.id,String(initial.rev),{name:'Editor',email:'editor@example.com'});
    else await restoreVersion(page.id,initial.rev);
    const after=(await readPageContentRow(page.id))!;
    expect(after.properties).toBe('');
    expect(after.rev).toBe(before.rev+1);
    expect((await listPageVersions(page.id))[0].rev).toBe(after.rev);
  } finally {await deleteTestSpace(space.slug);}
});

it('a copied binary page keeps its size and gets the title of its new path',async () => {
  const space=await fixture.createSpace(`Copy binary ${Date.now()}`,null);

  try {
    const bytes=Buffer.from('%PDF-1.4\n%%EOF\n');
    const page=await fixture.uploadFilePage(space.slug,'','report.pdf','.pdf',bytes);
    const copy=await fixture.duplicatePage(page.id);
    expect(copy.title).toBe(copy.path);
    const rows=await (await import('../db/pool.js')).query<{file_size:string}>('SELECT file_size FROM pages_index WHERE id=$1',[copy.id]);
    expect(Number(rows[0].file_size)).toBe(bytes.length);
  } finally {await deleteTestSpace(space.slug);}
});

it('renaming a parent rebases links to its tree attachments',async () => {
  const space=await fixture.createSpace(`Rename attachment ${Date.now()}`,null);

  try {
    const parent=await fixture.createPage({space:space.slug,parentPath:'',kind:'doc',title:'Parent'});
    const outside=await fixture.createPage({space:space.slug,parentPath:'',kind:'doc',title:'Outside'});
    await (await import('./fixture.js')).treeFile(space.slug,'parent/image.png',Buffer.from('image'));
    await fixture.writeDocBody(outside.id,'# Outside\n\n![image](parent/image.png)\n');
    await (await import('../collab.js')).renamePageSlug(parent.id,'renamed');
    expect(await fixture.readFreshDocBody(outside.id)).toContain('![image](renamed/image.png)');
  } finally {await deleteTestSpace(space.slug);}
});

it('trash restore retains binary size, bytes, properties and all earlier versions, in order',async () => {
  const user=await fixture.createUser({email:`restore-${Date.now()}@example.com`,name:'Editor',isAdmin:true});
  const space=await fixture.createSpace(`Restore binary ${Date.now()}`,user.id);

  try {
    const bytes=Buffer.from('%PDF-1.4\n%%EOF\n');
    const page=await fixture.uploadFilePage(space.slug,'','report.pdf','.pdf',bytes);
    await putSidecarText(space.slug,page.path,'owner: ann\n');
    // Operator decision 2026-11-14: restore keeps history. Build several versions, then trash and restore.
    const initial=(await listPageVersions(page.id))[0];

    for(let i=0;i<2;i++) await restoreFilePageVersion(page.id,String(initial.rev),{name:'Editor',email:'editor@example.com'});
    const earlier=await listPageVersions(page.id);
    expect(earlier.length,'harness: the page needs several versions before it is trashed').toBeGreaterThan(1);
    await fixture.deletePage(page.id,user.id);
    const {query}=await import('../db/pool.js');
    const [trash]=await query<{id:string}>('SELECT id FROM trash_items WHERE page_id=$1',[page.id]);
    const restored=await (await import('../trash/service.js')).restoreTrashItem(user,trash.id);
    const [metadata]=await query<{file_size:string}>('SELECT file_size FROM pages_index WHERE id=$1',[restored.pageId]);
    expect(Number(metadata.file_size)).toBe(bytes.length);
    expect(await (await import('./binaryPages.js')).readFilePageBytes(restored.pageId)).toEqual(bytes);
    expect((await readPageContentRow(restored.pageId))?.properties).toBe('owner: ann\n');
    // Operator decision 2026-11-14: restore moves all versions to the restored id. Trash and restore
    // each commit one revision of their own (pageContent.ts: trash writes rev+1, restore inserts the
    // trashed row's rev+1 as "the next commit of that content"), so the restored page holds every
    // earlier version unchanged, newest first, plus exactly those two.
    const top=earlier[0].rev;
    const restoredVersions=await listPageVersions(restored.pageId);
    expect(restoredVersions.map(v=>v.rev)).toEqual([top+2,top+1,...earlier.map(v=>v.rev)]);
    expect(restoredVersions.slice(2).map(v=>v.createdAt),'earlier versions keep their creation time').toEqual(earlier.map(v=>v.createdAt));

    if(restored.pageId!==page.id) expect(await listPageVersions(page.id),'versions left under the old id').toEqual([]);
  } finally {await deleteTestSpace(space.slug);}
});

it('the ZIP includes exact property text for binary and structured pages',async () => {
  const space=await fixture.createSpace(`ZIP properties ${Date.now()}`,null);

  try {
    const page=await fixture.createPage({space:space.slug,parentPath:'',kind:'board',title:'Board'});
    const properties='owner: ann # comment\ncode: "001"\n';
    await putSidecarText(space.slug,page.path,properties);
    const JSZip=(await import('jszip')).default;
    const archive=await JSZip.loadAsync(await (await import('../export/spaceZip.js')).buildSpaceZip(space.slug));
    expect(await archive.file(`.sotai/${page.path}.props.yaml`)?.async('string')).toBe(properties);
  } finally {await deleteTestSpace(space.slug);}
});

it('restoring base properties rebuilds the searchable property index',async () => {
  const space=await fixture.createSpace(`Base property index ${Date.now()}`,null);

  try {
    const page=await fixture.createPage({space:space.slug,parentPath:'',title:'Base',kind:'base'});
    const initial=(await listPageVersions(page.id))[0];
    await (await import('../properties.js')).updatePageProperties(page.id,{properties:{owner:'ann'}},true);
    const {query}=await import('../db/pool.js');
    expect((await query<{frontmatter:Record<string,unknown>}>('SELECT frontmatter FROM pages_index WHERE id=$1',[page.id]))[0].frontmatter.owner).toBe('ann');
    await restoreVersion(page.id,initial.rev);
    expect((await query<{frontmatter:Record<string,unknown>}>('SELECT frontmatter FROM pages_index WHERE id=$1',[page.id]))[0].frontmatter.owner).toBeUndefined();
  } finally {await deleteTestSpace(space.slug);}
});
