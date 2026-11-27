import { afterAll, beforeAll, expect, it } from 'vitest';
import { setUpTestSchema, deleteTestSpace } from '../db/testSchema.js';
import * as fixture from '../fixture.js';
import { folder, textPage, treeFile } from './fixture.js';
import { query, queryOne } from '../db/pool.js';
import { actorFor } from '../authorization/identity.js';
import * as authorization from '../authorization/store.js';
import { move } from '../authorization/resources.js';
import { emptyTrash } from '../trash/service.js';
import { prepareAsset, publishAsset, safeAttachmentName } from '../assetPublish.js';
import { transaction } from '../authorization/store.js';

/** A tree-mode publication, as the upload route performs it after its authority checks. */
const saveAssetIntoRepo = (space: string, name: string, bytes: Buffer) => {
  const asset = prepareAsset(bytes, safeAttachmentName(name));

  return transaction(() => publishAsset({ space, asset, mode: 'repo', createdBy: null })) as Promise<{ url: string; path: string }>;
};

let cleanup: () => Promise<void>;

beforeAll(async () => { cleanup = await setUpTestSchema(); });

afterAll(async () => { await cleanup(); });

it('a folder move rebases outgoing document links and incoming attachment links', async () => {
  const user = await fixture.createUser({email:`folder-${Date.now()}@example.com`,name:'Editor',isAdmin:true});
  const space = await fixture.createSpace(`Folder links ${Date.now()}`,user.id);

  try {
    await folder(space.slug,'notes'); await folder(space.slug,'archive');
    const inside = await textPage(space.slug,'notes/child.md','# Child\n\n[outside](../outside.md) ![image](image.png)\n');
    const outside = await textPage(space.slug,'outside.md','# Outside\n\n![image](notes/image.png)\n');
    await treeFile(space.slug,'notes/image.png','image');
    const nodes = (await authorization.current()).nodes;
    const source = nodes.find(n=>n.space===space.slug && n.path==='notes')!;
    const destination = nodes.find(n=>n.space===space.slug && n.path==='archive')!;
    await move(await actorFor(user),source.id,destination.id,user);
    expect(await fixture.readFreshDocBody(inside)).toBe('# Child\n\n[outside](../../outside.md) ![image](image.png)\n');
    expect(await fixture.readFreshDocBody(outside)).toBe('# Outside\n\n![image](archive/notes/image.png)\n');
  } finally { await deleteTestSpace(space.slug); }
});

it('tree uploads allocate a free logical path when a page already owns the name', async () => {
  const space = await fixture.createSpace(`Attachment collision ${Date.now()}`,null);

  try {
    const page = await fixture.uploadFilePage(space.slug,'assets','report.pdf','.pdf',Buffer.from('%PDF-page'));
    const asset = await saveAssetIntoRepo(space.slug,'report.pdf',Buffer.from('%PDF-attachment'));
    expect(asset.path).toBe('assets/report-2.pdf');
    await expect((await import('./binaryPages.js')).readFilePageBytes(page.id)).resolves.toEqual(Buffer.from('%PDF-page'));
  } finally { await deleteTestSpace(space.slug); }
});

it('a failed version purge keeps the trash row and reports failure', async () => {
  const user = await fixture.createUser({email:`purge-${Date.now()}@example.com`,name:'Admin',isAdmin:true});
  const space = await fixture.createSpace(`Purge failure ${Date.now()}`,user.id);

  try {
    const page = await fixture.createPage({space:space.slug,parentPath:'',title:'Saved',kind:'doc'});
    await fixture.deletePage(page.id,user.id);
    await query(`CREATE FUNCTION reject_version_purge() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'version purge unavailable'; END $$`);
    await query('CREATE TRIGGER reject_version_purge BEFORE DELETE ON page_versions FOR EACH STATEMENT EXECUTE FUNCTION reject_version_purge()');

    try {
      await expect(emptyTrash(user,space.slug)).rejects.toThrow('version purge unavailable');
      expect(await queryOne('SELECT id FROM trash_items WHERE page_id=$1',[page.id])).toBeDefined();
      expect(await queryOne('SELECT page_id FROM page_content WHERE page_id=$1 AND deleted',[page.id])).toBeDefined();
    } finally { await query('DROP TRIGGER reject_version_purge ON page_versions'); await query('DROP FUNCTION reject_version_purge()'); }
  } finally { await deleteTestSpace(space.slug); }
});
