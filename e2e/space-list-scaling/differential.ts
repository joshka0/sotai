// Differential oracle: the unchanged per-space function decides every expected count.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import * as fixture from '../../server/fixture.js';
import { setUpTestSchema, deleteTestSpace } from '../../server/db/testSchema.js';
import { requireIdentity } from '../../server/auth/identity.js';
import { sessionHeadersFor } from '../../server/auth/testSessions.js';
import { readablePageIds } from '../../server/auth/session.js';
import { readablePageCounts } from '../../server/authorization/pageCounts.js';
import { createPersonalToken } from '../../server/auth/tokens.js';
import { createShareLink, revokeShare } from '../../server/shares.js';
import { query } from '../../server/db/pool.js';

const cleanup = await setUpTestSchema();

const spaces: string[] = [];

const app = Fastify();

const results: object[] = [];

try {
  const user = (name: string, isAdmin = false) => fixture.createUser({ email: `count-${name.toLowerCase()}@example.com`, name, isAdmin });
  const admin = await user('Admin', true), owner = await user('Owner'), member = await user('Member');
  const guest = await user('Guest'), outsider = await user('Outsider');

  for (let i = 0; i < 2; i++) spaces.push((await fixture.createSpace(`Count private ${i}`, owner.id)).slug);
  await fixture.setMembership(spaces[0], member.id, 'viewer');
  const restricted = await fixture.requireEntry((await fixture.createPage({ space: spaces[0], parentPath: '', title: 'Restricted', kind: 'doc' })).id);
  await fixture.setAccess(owner, restricted, 'restricted', [{ userId: guest.id, role: 'viewer' }]);
  await fixture.createPage({ space: spaces[0], parentPath: '.agent', title: 'Rules', kind: 'doc' });
  const target = await fixture.requireEntry((await fixture.createPage({ space: spaces[1], parentPath: '', title: 'Private link', kind: 'doc' })).id);
  await fixture.setAccess(owner, target, 'restricted', []);
  const link = await createShareLink(target.id, owner.id, 'view', 'http://127.0.0.1:4870');
  const token = await createPersonalToken(member.id, 'Read counts', ['read']);
  app.decorateRequest('authUser', null);
  await app.register(cookie);
  await app.register(async scoped => {
    scoped.addHook('onRequest', requireIdentity);
    scoped.get('/__compare', async request => {
      const old = Object.fromEntries(await Promise.all(spaces.map(async space => [space, (await readablePageIds(request.authUser!, space)).size])));
      const grouped = await readablePageCounts(request.authUser!, spaces);

      return { old, grouped: Object.fromEntries(spaces.map(space => [space, grouped.get(space) ?? 0])) };
    });
  });
  await app.ready();

  const cases = [
    { label: 'admin', headers: await sessionHeadersFor(admin.id), suffix: '' },
    { label: 'owner', headers: await sessionHeadersFor(owner.id), suffix: '' },
    { label: 'member', headers: await sessionHeadersFor(member.id), suffix: '' },
    { label: 'guest', headers: await sessionHeadersFor(guest.id), suffix: '' },
    { label: 'no-access', headers: await sessionHeadersFor(outsider.id), suffix: '' },
    { label: 'personal-token', headers: { authorization: `Bearer ${token.token}` }, suffix: '' },
    { label: 'share-link-session', headers: await sessionHeadersFor(outsider.id), suffix: `?share=${link.id}` },
  ];

  async function compare(item: typeof cases[number]) {
    const response = await app.inject({ method: 'GET', url: `/__compare${item.suffix}`, headers: item.headers });
    assert.equal(response.statusCode, 200, response.body);
    const body = response.json();
    results.push({ principal: item.label, ...body, equal: JSON.stringify(body.old) === JSON.stringify(body.grouped) });
  }

  for (const item of cases) await compare(item);
  await revokeShare(link.id, owner.id);
  await compare({ ...cases[6], label: 'revoked-share-link' });
  // F07: the index can name a different path while a move publishes its state; authority is by id.
  await query("UPDATE pages_index SET path='pending-key.md' WHERE id=$1", [target.id]);
  await compare({ ...cases[0], label: 'admin-index-key-drift' });
  await fs.writeFile(process.argv[2], JSON.stringify(results, null, 2));
  assert(results.every((r: any) => r.equal), JSON.stringify(results.filter((r: any) => !r.equal)));
  console.log(`PASS ${results.length} principals/states × ${spaces.length} spaces; exact old/new counts`);
} finally {
  await app.close();

  for (const space of spaces) await deleteTestSpace(space);
  await cleanup();
}
