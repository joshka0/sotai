import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import * as fixture from './fixture.js';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import { requireIdentity } from './auth/identity.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { registerSpaceRoutes } from './spaceRoutes.js';
import { readablePageIds } from './auth/session.js';
import * as kernel from './authz/kernel.js';
import type { SpaceInfo, User } from '../shared/contracts.js';

let cleanup: () => Promise<void>;

let app: FastifyInstance;

let admin: User, manager: User, viewer: User, guest: User;

let spaces: string[];

let hidden: Awaited<ReturnType<typeof fixture.requireEntry>>;

beforeAll(async () => {
  cleanup = await setUpTestSchema();
  const create = (name: string, isAdmin = false) => fixture.createUser({ name, email: `space-list-${name.toLowerCase()}@example.com`, isAdmin });
  admin = await create('Admin', true);
  manager = await create('Manager');
  viewer = await create('Viewer');
  guest = await create('Guest');
  spaces = [];

  for (let i = 0; i < 3; i++) spaces.push((await fixture.createSpace(`List space ${i}`, manager.id)).slug);

  for (const slug of spaces.slice(0, 2)) await fixture.setMembership(slug, viewer.id, 'viewer');
  hidden = await fixture.requireEntry((await fixture.createPage({ space: spaces[0], parentPath: '', title: 'Restricted', kind: 'doc' })).id);
  await fixture.setAccess(manager, hidden, 'restricted', []);
  await fixture.createPage({ space: spaces[0], parentPath: '.agent', title: 'Rules', kind: 'doc' });
  const shared = await fixture.requireEntry((await fixture.createPage({ space: spaces[2], parentPath: '', title: 'Shared', kind: 'doc' })).id);
  await fixture.setAccess(manager, shared, 'restricted', [{ userId: guest.id, role: 'viewer' }]);
  app = Fastify();
  app.decorateRequest('authUser', null);
  await app.register(cookie);
  await app.register(async scoped => {
    scoped.addHook('onRequest', requireIdentity);
    registerSpaceRoutes(scoped);
  });
  await app.ready();
});

afterAll(async () => {
  await app?.close();

  for (const slug of spaces ?? []) await deleteTestSpace(slug);
  await cleanup?.();
});

async function list(user: User): Promise<SpaceInfo[]> {
  const headers = await sessionHeadersFor(user.id);
  const response = await app.inject({ method: 'GET', url: '/api/spaces', headers });
  expect(response.statusCode, response.body).toBe(200);

  return response.json().spaces;
}

it('enumerates readable pages once for membership and once for all space counts', async () => {
  const headers = await sessionHeadersFor(admin.id);
  const lookup = vi.spyOn(kernel, 'lookup');

  try {
    const response = await app.inject({ method: 'GET', url: '/api/spaces', headers });
    expect(response.statusCode, response.body).toBe(200);
    const result: SpaceInfo[] = response.json().spaces;
    expect(result).toHaveLength(3);
    expect(spaces.map(slug => result.find(s => s.slug === slug)?.pageCount)).toEqual([3, 1, 2]);
    expect(lookup.mock.calls.filter(call => call[3].$ === 'PageType')).toHaveLength(2);
  } finally { lookup.mockRestore(); }
});

it('keeps restricted and agent pages out of viewer counts and observes a later access change', async () => {
  const check = async () => {
    const result = await list(viewer);
    expect(result).toHaveLength(2);

    for (const item of result) expect(item.pageCount).toBe((await readablePageIds(viewer, item.slug)).size);

    return result.find(s => s.slug === spaces[0])!.pageCount;
  };

  expect(await check()).toBe(1);
  await fixture.setAccess(manager, hidden, 'space', []);
  expect(await check()).toBe(2);
  await fixture.setAccess(manager, hidden, 'restricted', []);
});

it('keeps a guest space free of page counts and agent metadata', async () => {
  expect(await list(guest)).toEqual([{ slug: spaces[2], name: 'List space 2', myRole: 'guest' }]);
});
