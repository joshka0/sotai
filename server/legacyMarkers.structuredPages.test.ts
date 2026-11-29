import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ulid } from 'ulidx';
import { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import type { FormDoc, PageDoc, PageMeta, PagePropertiesResponse } from '../shared/contracts.js';
import { parseFormFile, serializeFormFile } from '../shared/forms/index.js';
import { parseTableFile, serializeTableFile } from '../shared/tables/index.js';
import { requireIdentity } from './auth/identity.js';
import { createTestSession } from './auth/testSessions.js';
import { browserSocketPolyfill } from './auth/testSocket.js';
import { registerWriteCredentialContext } from './auth/writeCredential.js';
import { userViewer } from './authorization/visibility.js';
import { attachToServer, initCollab, isDocLive, tableRoots } from './collab.js';
import { fixtureDoc } from './collabTables.fixture.js';
import { closeCollab } from './content/collabServer.js';
import { textPage } from './content/fixture.js';
import { indexBehind } from './content/savedPage.js';
import { closeRedis } from './db/redis.js';
import { setUpTestSchema } from './db/testSchema.js';
import { createSpace, createUser } from './fixture.js';
import { readFrontmatterBlock } from './frontmatter.js';
import { getPageMetadata } from './indexV2/read.js';
import { registerPagePutRoute } from './pagePutRoute.js';
import { registerPageRoutes } from './pageRoutes.js';
import { registerPageStructureRoutes } from './pageStructureRoutes.js';
import { registerPropertiesRoutes } from './propertiesRoutes.js';
import { readCommittedBody } from './storage.js';
import { registerTableRoutes } from './tables/routes.js';
import { bindSaveActor } from './tasks/saveActor.js';
import { pollUntil, waitSynced } from './testWait.js';

const app = Fastify();
const ownerProperty = 'audience: staff';
const formTablePath = 'requests.table.md';
type StructuredKind = 'table' | 'form';

let teardown: (() => Promise<void>) | undefined;
let space: string;
let viewer: ReturnType<typeof userViewer>;
let headers: Record<string, string>;
let origin: string;

beforeAll(async () => {
  teardown = await setUpTestSchema();
  const owner = await createUser({ email: 'owner@example.com', name: 'Owner', isAdmin: false });
  viewer = userViewer(owner);
  space = (await createSpace('Legacy structured pages', owner.id)).slug;
  ({ headers } = await createTestSession(owner.id));

  registerWriteCredentialContext(app);
  app.decorateRequest('authUser', null);
  app.decorateRequest('identity', null);
  await app.register(cookie);
  app.addHook('onRequest', requireIdentity);
  app.addHook('preValidation', bindSaveActor);
  registerPagePutRoute(app);
  registerPageRoutes(app);
  registerPageStructureRoutes(app);
  registerPropertiesRoutes(app);
  registerTableRoutes(app);
  await seedTable(formTablePath);
  initCollab();
  attachToServer(app.server);
  origin = await app.listen({ host: '127.0.0.1', port: 0 });
}, 90_000);

afterAll(async () => {
  try {
    await closeCollab();
    await app.close();
  } finally {
    await closeRedis();
    await teardown?.();
  }
}, 60_000);

async function seedTable(path: string, frontmatter = 'folio: table') {
  const doc = fixtureDoc(ulid());
  const raw = serializeTableFile(doc).replace('sotai: table', `${frontmatter}\n${ownerProperty}`);
  expect(parseTableFile(raw)).toEqual(doc);
  const id = await textPage(space, path, raw, doc.meta.id);
  expect(await readCommittedBody(id)).toBe(raw);

  return id;
}

async function seedForm(path: string, marker = 'folio: form') {
  const doc: FormDoc = {
    meta: { id: ulid(), version: 1 },
    table: formTablePath,
    title: 'Sign up',
    public: false,
    fields: [{ columnId: 'owner', label: 'Owner', kind: 'text', required: false }],
    body: 'Choose an owner.\n',
  };
  const raw = serializeFormFile(doc).replace('sotai: form', `${marker}\n${ownerProperty}`);
  expect(parseFormFile(raw)).toMatchObject(doc);
  const id = await textPage(space, path, raw, doc.meta.id);
  expect(await readCommittedBody(id)).toBe(raw);

  return id;
}

function parsedFile(result: ReturnType<typeof parseTableFile> | ReturnType<typeof parseFormFile>) {
  return 'meta' in result ? result : result.message;
}

function expectCurrentFile(raw: string, kind: StructuredKind) {
  const frontmatter = readFrontmatterBlock(raw);
  expect.soft(frontmatter.parseable, 'saved front matter parses').toBe(true);
  expect.soft(frontmatter.data, 'current marker and own property').toMatchObject({ sotai: kind, audience: 'staff' });
  expect.soft(frontmatter.data, 'old marker').not.toHaveProperty('folio');
}

it('LR11 a table row PATCH rewrites the marker and keeps the property', async () => {
  const id = await seedTable('schedule.table.md');
  const response = await app.inject({
    method: 'PATCH',
    url: `/api/tables/${id}/rows/r0000001`,
    headers,
    payload: { values: { owner: 'Alex' } },
  });
  expect(response.statusCode, response.body).toBe(200);

  const raw = await readCommittedBody(id);
  expectCurrentFile(raw, 'table');
  expect.soft(parsedFile(parseTableFile(raw)), 'saved table and edited row').toMatchObject({
    meta: { id },
    rows: expect.arrayContaining([expect.objectContaining({ id: 'r0000001', values: expect.objectContaining({ owner: 'Alex' }) })]),
  });
}, 60_000);

async function deleteFirstRowInRoom(id: string) {
  const doc = new Y.Doc();
  const provider = new WebsocketProvider(`${origin.replace('http:', 'ws:')}/collab`, id, doc, {
    WebSocketPolyfill: browserSocketPolyfill(headers),
    disableBc: true,
  });

  try {
    await waitSynced(provider, 20_000);
    const { rows } = tableRoots(doc);
    await pollUntil(() => rows.length === 3, 20_000);
    rows.delete(0, 1);
    await pollUntil(async () => !(await readCommittedBody(id)).includes('r0000001'), 25_000);
  } finally {
    provider.destroy();
    doc.destroy();
    await pollUntil(() => !isDocLive(id), 20_000);
  }
  return readCommittedBody(id);
}

it('LR11 a WebSocket table room saves an edit with the current marker and keeps the property', async () => {
  const id = await seedTable('room.table.md');
  const raw = await deleteFirstRowInRoom(id);
  expectCurrentFile(raw, 'table');
  expect.soft(parsedFile(parseTableFile(raw)), 'the room edit leaves the other two rows readable').toMatchObject({
    meta: { id },
    rows: [{ id: 'r0000002' }, { id: 'r0000003' }],
  });
}, 110_000);

it('LR11 a form definition PUT rewrites the marker and keeps the property', async () => {
  const id = await seedForm('signup.form.md');
  const before = await readCommittedBody(id);
  const response = await app.inject({
    method: 'PUT',
    url: `/api/pages/${id}`,
    headers,
    payload: { markdown: before.replace('title: Sign up', 'title: Join the list') },
  });
  expect(response.statusCode, response.body).toBe(200);

  const raw = await readCommittedBody(id);
  expectCurrentFile(raw, 'form');
  expect.soft(parsedFile(parseFormFile(raw)), 'saved form and changed title').toMatchObject({
    meta: { id },
    table: formTablePath,
    title: 'Join the list',
  });
}, 60_000);

it.each(['table', 'form'] satisfies StructuredKind[])('LR11 copying an old %s writes the current marker and keeps the property', async (kind) => {
  const path = `copy-source.${kind}.md`;
  const id = kind === 'table' ? await seedTable(path) : await seedForm(path);
  const parse = kind === 'table' ? parseTableFile : parseFormFile;
  const before = await readCommittedBody(id);
  const source = parse(before);
  if (!('meta' in source)) throw new Error(source.message);
  const copy = await app.inject({
    method: 'POST',
    url: `/api/pages/${id}/copy`,
    headers,
    payload: { toSpace: space, toParentPath: '', includeChildren: false },
  });
  expect(copy.statusCode, copy.body).toBe(201);

  const copiedId = copy.json<PageMeta>().id;
  expect(copiedId).not.toBe(id);
  const raw = await readCommittedBody(copiedId);
  expectCurrentFile(raw, kind);
  expect.soft(parsedFile(parse(raw)), 'the copy parses with a fresh page ID').toEqual({
    ...source,
    meta: { ...source.meta, id: copiedId },
  });
  expect.soft(await readCommittedBody(id), 'the source copy keeps its original bytes').toBe(before);
}, 60_000);

it.each(['table', 'form'] satisfies StructuredKind[])('LR12 an old %s hides its marker and stays readable after saving sotai:review', async (kind) => {
  const path = `properties.${kind}.md`;
  const id = kind === 'table' ? await seedTable(path) : await seedForm(path);
  const parse = kind === 'table' ? parseTableFile : parseFormFile;
  const before = parse(await readCommittedBody(id));
  const url = `/api/pages/${id}/properties`;
  const read = await app.inject({ method: 'GET', url, headers });
  expect(read.statusCode, read.body).toBe(200);
  const current = read.json<PagePropertiesResponse>();
  expect.soft(current.properties, 'properties panel before save').toEqual({ audience: 'staff' });
  expect.soft((await getPageMetadata({ id }, viewer)).properties, 'index before save').toEqual({ audience: 'staff' });

  const properties = { audience: 'members', 'sotai:review': 'approved' };
  const saved = await app.inject({ method: 'PUT', url, headers, payload: { etag: current.etag, properties } });
  expect(saved.statusCode, saved.body).toBe(200);
  expect.soft(saved.json<PagePropertiesResponse>().properties, 'properties panel after save').toEqual(properties);
  const reread = await app.inject({ method: 'GET', url, headers });
  expect(reread.statusCode, reread.body).toBe(200);
  expect.soft(reread.json<PagePropertiesResponse>().properties, 'properties panel on a fresh read').toEqual(properties);
  expect.soft(parsedFile(parse(await readCommittedBody(id))), 'the original definition stays readable').toEqual(before);
  await expect.poll(() => indexBehind(id), { timeout: 25_000 }).toBe(false);
  expect.soft((await getPageMetadata({ id }, viewer)).properties, 'index after save').toEqual(properties);
}, 60_000);

it('LR12 a table can keep a numeric folio property through a property save', async () => {
  const id = await seedTable('numeric-property.table.md', 'sotai: table\nfolio: 5');
  const url = `/api/pages/${id}/properties`;
  const read = await app.inject({ method: 'GET', url, headers });
  expect(read.statusCode, read.body).toBe(200);
  const current = read.json<PagePropertiesResponse>();
  expect(current.properties).toEqual({ folio: 5, audience: 'staff' });
  expect((await getPageMetadata({ id }, viewer)).properties).toEqual(current.properties);

  const properties = { folio: 5, audience: 'members' };
  const saved = await app.inject({ method: 'PUT', url, headers, payload: { etag: current.etag, properties } });
  expect(saved.statusCode, saved.body).toBe(200);
  expect(saved.json<PagePropertiesResponse>().properties).toEqual(properties);
  await expect.poll(() => indexBehind(id), { timeout: 25_000 }).toBe(false);
  expect((await getPageMetadata({ id }, viewer)).properties).toEqual(properties);
  expect(readFrontmatterBlock(await readCommittedBody(id)).data).toMatchObject({ sotai: 'table', ...properties });
}, 60_000);

it.each(['table', 'form'] satisfies StructuredKind[])('LR14 an old %s refuses a folio property and stays readable', async (kind) => {
  const path = `reserved-property.${kind}.md`;
  const id = kind === 'table' ? await seedTable(path) : await seedForm(path);
  const parse = kind === 'table' ? parseTableFile : parseFormFile;
  const before = await readCommittedBody(id);
  const url = `/api/pages/${id}/properties`;
  const read = await app.inject({ method: 'GET', url, headers });
  expect(read.statusCode, read.body).toBe(200);
  const { canEdit, etag } = read.json<PagePropertiesResponse>();
  expect(canEdit).toBe(true);

  const saved = await app.inject({
    method: 'PUT', url, headers,
    payload: { etag, properties: { audience: 'staff', folio: 'schedule' } },
  });
  expect.soft(saved.statusCode, saved.body).toBeGreaterThanOrEqual(400);
  expect.soft(saved.statusCode, saved.body).toBeLessThan(500);
  expect.soft(await readCommittedBody(id), 'the refused save leaves the stored file byte-identical').toBe(before);

  const page = await app.inject({ method: 'GET', url: `/api/pages/${id}`, headers });
  expect(page.statusCode, page.body).toBe(200);
  expect(parsedFile(parse(page.json<PageDoc>().markdown ?? ''))).toEqual(parse(before));
}, 60_000);

it.each(['table', 'form'] satisfies StructuredKind[])('LR15 a current %s saves and reads a folio property with the marker value', async (kind) => {
  const path = `marker-value.${kind}.md`;
  const id = kind === 'table' ? await seedTable(path, 'sotai: table') : await seedForm(path, 'sotai: form');
  const parse = kind === 'table' ? parseTableFile : parseFormFile;
  const before = parse(await readCommittedBody(id));
  const url = `/api/pages/${id}/properties`;
  const read = await app.inject({ method: 'GET', url, headers });
  expect(read.statusCode, read.body).toBe(200);
  const { etag } = read.json<PagePropertiesResponse>();
  const properties = { folio: kind, audience: 'staff', reviewed: true };

  const saved = await app.inject({ method: 'PUT', url, headers, payload: { etag, properties } });
  expect(saved.statusCode, saved.body).toBe(200);
  expect.soft(saved.json<PagePropertiesResponse>().properties, 'the property save returns all own properties').toEqual(properties);

  const reread = await app.inject({ method: 'GET', url, headers });
  expect(reread.statusCode, reread.body).toBe(200);
  expect.soft(reread.json<PagePropertiesResponse>().properties, 'the properties read returns all own properties').toEqual(properties);
  const raw = await readCommittedBody(id);
  expect.soft(readFrontmatterBlock(raw).data, 'the stored marker and properties').toMatchObject({ sotai: kind, ...properties });
  expect.soft(parsedFile(parse(raw)), 'the saved definition still parses').toEqual(before);

  if (kind === 'form') return;

  const edited = await app.inject({
    method: 'PATCH',
    url: `/api/tables/${id}/rows/r0000003`,
    headers,
    payload: { values: { owner: 'Alex' } },
  });
  expect(edited.statusCode, edited.body).toBe(200);
  const patched = await readCommittedBody(id);
  expect.soft(readFrontmatterBlock(patched).data, 'the table edit keeps all own properties').toMatchObject({ sotai: kind, ...properties });
  expect.soft(parsedFile(parseTableFile(patched)), 'the edited row parses').toMatchObject({
    rows: expect.arrayContaining([expect.objectContaining({ id: 'r0000003', values: expect.objectContaining({ owner: 'Alex' }) })]),
  });

  const afterRoom = await deleteFirstRowInRoom(id);
  expect.soft(readFrontmatterBlock(afterRoom).data, 'the room save keeps all own properties').toMatchObject({ sotai: kind, ...properties });
  expect(parsedFile(parseTableFile(afterRoom))).toMatchObject({
    meta: { id },
    rows: [{ id: 'r0000002' }, { id: 'r0000003', values: { owner: 'Alex' } }],
  });
}, 120_000);

it('LR15 a stored table with both keys opens and keeps its properties in a room save', async () => {
  const doc = fixtureDoc(ulid());
  const raw = serializeTableFile(doc).replace('sotai: table', `sotai: table\nfolio: table\n${ownerProperty}\nreviewed: true`);
  const id = await textPage(space, 'both-keys.table.md', raw, doc.meta.id);
  const before = await readCommittedBody(id);
  expect(before).toBe(raw);
  expect.soft(parsedFile(parseTableFile(before)), 'the stored file with both keys parses').toEqual(doc);

  const after = await deleteFirstRowInRoom(id);
  expect.soft(readFrontmatterBlock(after).data, 'the room save keeps the marker and all own properties').toMatchObject({
    sotai: 'table', folio: 'table', audience: 'staff', reviewed: true,
  });
  expect(parsedFile(parseTableFile(after))).toMatchObject({
    meta: { id },
    rows: [{ id: 'r0000002' }, { id: 'r0000003' }],
  });
}, 110_000);
