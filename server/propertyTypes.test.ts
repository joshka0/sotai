import { textPage, setting } from './content/fixture.js';
import { readSotaiSettingsFile } from './spaceAppearance.js';
/**
 * Property types of a space (Obsidian brief, wave 3), real PG + real git:
 * `.folio/properties.json` wins, `.obsidian/types.json` is the default
 * (`multitext` read as `list`), `known` is inferred from the front matter the
 * caller may read, and PUT writes Sotai's file as ONE commit of that path.
 */
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { SpacePropertyTypesResponse, User } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import * as session from './auth/session.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import * as pageAccess from './fixture.js';
import { registerPropertiesRoutes } from './propertiesRoutes.js';
import { inferPropertyType, normalizePropertyType, parseTypesFile, renderTypesFile } from './propertyTypes.js';
import * as storage from './fixture.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';

const execFileAsync = promisify(execFile);

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerPropertiesRoutes(scope);
  });
  await app.ready();

  return app;
}

describe('property type helpers (pure)', () => {
  it('reads either file leniently: multitext is a list, unknown types and non-objects are dropped', () => {
    expect(normalizePropertyType('multitext')).toBe('list');
    expect(normalizePropertyType('aliases')).toBe('aliases');
    expect(normalizePropertyType('rating')).toBeNull();
    expect(parseTypesFile('{"types":{"due":"date","cats":"multitext","x":"weird","":"text"},"extra":1}')).toEqual({ types: { cats: 'list', due: 'date' }, rest: { extra: 1 } });
    expect(parseTypesFile('[1,2]')).toBeNull();
    expect(parseTypesFile('not json')).toBeNull();
    expect(renderTypesFile({ z: 'text', a: 'number' }, '{"v":1,"types":{"old":"text"},"note":"kept"}')).toBe('{\n  "v": 1,\n  "types": {\n    "a": "number",\n    "z": "text"\n  },\n  "note": "kept"\n}\n');
  });

  it('infers a type from a value', () => {
    expect(inferPropertyType('labels', 'a b')).toBe('tags');
    expect(inferPropertyType('aliases', ['x'])).toBe('aliases');
    expect(inferPropertyType('n', 3)).toBe('number');
    expect(inferPropertyType('b', false)).toBe('checkbox');
    expect(inferPropertyType('l', ['a'])).toBe('list');
    expect(inferPropertyType('d', '2024-05-01')).toBe('date');
    expect(inferPropertyType('d', new Date('2024-05-01T00:00:00Z'))).toBe('date');
    expect(inferPropertyType('t', '2024-05-01T10:30:00')).toBe('datetime');
    expect(inferPropertyType('s', 'hello')).toBe('text');
    expect(inferPropertyType('s', null)).toBe('text');
  });
});

describe('GET/PUT /api/spaces/:space/property-types (real PG + git)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let owner: User;
  let editor: User;
  let slug: string;
  let dir: string;
  const auth: Record<string, Record<string, string>> = {};

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await buildApp();
    const stamp = Date.now();
    owner = await authStore.createUser({ email: `ptypes-owner-${stamp}@example.com`, name: 'Owner', isAdmin: false });
    editor = await authStore.createUser({ email: `ptypes-editor-${stamp}@example.com`, name: 'Editor', isAdmin: false });
    slug = (await storage.createSpace(`PTypes ${stamp}`, owner.id)).slug;
    await authStore.setMembership(slug, owner.id, 'admin');
    await authStore.setMembership(slug, editor.id, 'editor');

    for (const [name, user] of [['owner', owner], ['editor', editor]] as const) {
      auth[name] = await sessionHeadersFor(user.id);
    }

    const put = async (rel: string, text: string) => {
      await textPage(slug,rel,text);
    };

    await put('a.md', '---\nid: 01PTYPESA0000000000000000A\ntags: [x]\ndue: 2024-05-01\nrating: 4\ndone: true\nauthors: [ann, bob]\nmeeting: 2024-05-01T10:30:00\nnote: hi\nempty:\n---\n# A\n');
    await put('b.md', '---\nid: 01PTYPESB0000000000000000B\nlabels: y\naliases: [Bee]\nrating: "five"\ndue: 2024-06-01\nnote: there\n---\n# B\n');
    await put('c.md', '---\nid: 01PTYPESC0000000000000000C\nrating: 5\nsecret_key: s\n---\n# C\n');
    await put('_templates/t.md', '---\nid: 01PTYPEST0000000000000000T\ntemplate_only: 1\n---\n# T\n');
    await pageAccess.setAccess(owner, (await storage.getEntry('01PTYPESC0000000000000000C'))!, 'restricted', []);
  });
  afterAll(async () => {
    await app.close();
    await deleteTestSpace(slug);
    await teardownSchema();
  });

  const get = async (who = 'editor') => {
    const res = await app.inject({ method: 'GET', url: `/api/spaces/${slug}/property-types`, headers: auth[who] });

    return { status: res.statusCode, body: res.json() as SpacePropertyTypesResponse };
  };

  it('known: every front matter key of the readable documents, its most common inferred type and page count (id and templates left out)', async () => {
    const res = await get('editor');
    expect(res.status).toBe(200);
    expect(res.body.source).toBe('none');
    expect(res.body.types).toEqual({});
    const known = Object.fromEntries(res.body.known.map((k) => [k.key, [k.inferred, k.pages]]));
    expect(known).toEqual({
      tags: ['tags', 1],
      labels: ['tags', 1],
      aliases: ['aliases', 1],
      due: ['date', 2],
      rating: ['number', 2], // 4 on a, "five" on b (c is hidden from the editor): a 1:1 tie goes to the more specific type
      done: ['checkbox', 1],
      authors: ['list', 1],
      meeting: ['datetime', 1],
      note: ['text', 2],
      empty: ['text', 1],
    });
    // the owner also sees the restricted page
    const ownerKnown = Object.fromEntries((await get('owner')).body.known.map((k) => [k.key, [k.inferred, k.pages]]));
    expect(ownerKnown.rating).toEqual(['number', 3]);
    expect(ownerKnown.secret_key).toEqual(['text', 1]);
  });

  it('declared property types come from the space settings', async () => {
    await setting(slug,'properties.json',JSON.stringify({v:1,types:{rating:'number'}}));
    const res=await get();
    expect(res.body).toMatchObject({source:'sotai',types:{rating:'number'}});
    expect(res.body.types).not.toHaveProperty('due');
  });

  it('PUT: space admin only, writes declared types in space settings, accepts an unchanged value', async () => {
    expect((await app.inject({ method: 'PUT', url: `/api/spaces/${slug}/property-types`, headers: auth.editor, payload: { types: { due: 'date' } } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'PUT', url: `/api/spaces/${slug}/property-types`, headers: auth.owner, payload: { types: { due: 'rating' } } })).statusCode).toBe(400);

    const res = await app.inject({ method: 'PUT', url: `/api/spaces/${slug}/property-types`, headers: auth.owner, payload: { types: { rating: 'number', authors: 'list' } } });
    expect(res.statusCode).toBe(200);
    expect((res.json() as SpacePropertyTypesResponse).source).toBe('sotai');
    expect((await readSotaiSettingsFile(slug,'properties.json'))!.content).toBe('{\n  "v": 1,\n  "types": {\n    "authors": "list",\n    "rating": "number"\n  }\n}\n');

    const again = await app.inject({ method: 'PUT', url: `/api/spaces/${slug}/property-types`, headers: auth.owner, payload: { types: { authors: 'list', rating: 'number' } } });
    expect(again.statusCode).toBe(200);
  });
});
