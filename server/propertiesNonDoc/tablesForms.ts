import { expect, it } from "vitest";
import { parseTableFile, isTableParseError } from "../../shared/tables/index.js";
import { userViewer } from "../authorization/visibility.js";
import { getPageMetadata } from "../indexV2/read.js";
import { reindexPage } from "../testWait.js";
import { readSpacePropertyTypes } from "../propertyTypes.js";
import * as storage from "../fixture.js";
import { blockOf, editor, get, put, search, slug } from './fixture.js';


export function registerTablesForms(): void {


  it('a data table: own keys only, reserved keys hidden and byte-identical, kept across table saves, indexed', async () => {
    const page = await storage.createPage({ space: slug, parentPath: '', title: 'Plan', kind: 'table' });
    const entry = (await storage.getEntry(page.id))!;
    const before = await storage.readCommittedBody(entry.id);

    const first = await get(page.id);
    expect(first.status).toBe(200);
    expect(first.body.properties).toEqual({});
    expect(first.body.canEdit).toBe(true);
    expect(first.body.readOnly).toEqual([]);
    expect(first.body.sidecar).toBeUndefined();

    // a reserved key is refused, nothing written
    expect((await put(page.id, { properties: { columns: [] } })).status).toBe(400);
    expect((await put(page.id, { properties: { id: 'X' } })).status).toBe(400);
    expect(await storage.readCommittedBody(entry.id)).toBe(before);

    const saved = await put(page.id, { properties: { owner: 'ann', due: '2024-05-01', tags: ['planning', '#q3'] }, etag: first.body.etag });
    expect(saved.status).toBe(200);
    expect(saved.body.properties).toEqual({ owner: 'ann', due: '2024-05-01', tags: ['planning', 'q3'] });
    const after = await storage.readCommittedBody(entry.id);
    // every reserved line stays, the new keys are appended to the block, the body is untouched
    const reservedBlock = blockOf(before);
    expect(after.startsWith(reservedBlock.slice(0, -5))).toBe(true);
    expect(after).toContain('owner: ann\ndue: 2024-05-01\ntags:\n  - planning\n  - q3\n---\n');
    expect(after.slice(blockOf(after).length)).toBe(before.slice(reservedBlock.length));
    const parsed = parseTableFile(after);
    expect(isTableParseError(parsed)).toBe(false);

    // a stale etag is a 409; a reader cannot edit
    expect((await put(page.id, { properties: {}, etag: first.body.etag })).status).toBe(409);
    expect((await get(page.id, 'reader')).body.canEdit).toBe(false);
    expect((await put(page.id, { properties: {} }, 'reader')).status).toBe(403);

    // an ordinary table save (the codec rebuilds the block) keeps the own keys, byte for byte
    if (isTableParseError(parsed)) throw new Error('unreachable');
    await storage.writeTableDoc(page.id, { ...parsed, head: `${parsed.head}More prose.\n\n` });
    const resaved = await storage.readCommittedBody(entry.id);
    expect(resaved).toContain('owner: ann\ndue: 2024-05-01\ntags:\n  - planning\n  - q3\n');
    expect(resaved).toContain('More prose.');
    // the tree's order keeps them too
    await storage.setTableOrder((await storage.getEntry(page.id))!, 7);
    expect(await storage.readCommittedBody(entry.id)).toContain('due: 2024-05-01\n');

    // the index: tags, prop:, sotai_get_page_metadata (own keys only), the space's known keys
    expect(await search('tag:q3')).toContain(page.id);
    expect(await search('prop:owner=ann')).toContain(page.id);
    const meta = await getPageMetadata((await storage.getEntry(page.id))!, userViewer(editor));
    // (the index keeps a YAML date as jsonb does for documents: an ISO timestamp)
    expect(meta.properties).toEqual({ owner: 'ann', due: '2024-05-01T00:00:00.000Z', tags: ['planning', 'q3'] });
    expect(meta.tags.map((t) => t.tag).sort()).toEqual(['planning', 'q3']);
    const known = (await readSpacePropertyTypes(slug, userViewer(editor))).known.map((k) => k.key);
    expect(known).toEqual(expect.arrayContaining(['owner', 'due']));
    expect(known).not.toContain('columns');

    // the index rebuilt from the committed content gives the same properties
    await reindexPage(page.id);
    expect((await getPageMetadata((await storage.getEntry(page.id))!, userViewer(editor))).properties).toEqual({ owner: 'ann', due: '2024-05-01T00:00:00.000Z', tags: ['planning', 'q3'] });

    // removing every own key leaves the reserved block as the codec wrote it
    expect((await put(page.id, { properties: {} })).status).toBe(200);
    const cleared = await storage.readCommittedBody(entry.id);
    expect(cleared).not.toContain('owner:');
    expect(isTableParseError(parseTableFile(cleared))).toBe(false);
  });


  it('a form: title / fields / table stay reserved; a definition save keeps the own keys', async () => {
    const table = await storage.createPage({ space: slug, parentPath: '', title: 'Requests', kind: 'table' });
    const form = await storage.createFormFromTable(table.id);
    const entry = (await storage.getEntry(form.id))!;
    const got = await get(form.id);
    expect(got.body.properties).toEqual({});
    expect((await put(form.id, { properties: { title: 'Hijack' } })).status).toBe(400);
    expect((await put(form.id, { properties: { audience: 'staff', tags: ['intake'] } })).status).toBe(200);
    const doc = await storage.readFreshFormDoc(form.id);
    await storage.writeFormDoc(form.id, { ...doc, title: 'Requests form', description: 'Tell us' });
    const raw = await storage.readCommittedBody(entry.id);
    expect(raw).toContain('title: Requests form');
    expect(raw).toContain('audience: staff\ntags:\n  - intake\n');
    expect((await get(form.id)).body.properties).toEqual({ audience: 'staff', tags: ['intake'] });
    expect(await search('tag:intake')).toContain(form.id);
  });
}
