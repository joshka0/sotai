// Items T1-T3 of FAILURE-LIST.md: a trash restore keeps the page's restriction and grants.
import assert from 'node:assert/strict';
import * as c from './client.ts';
import { admin, item, member, setup } from './fixtures.ts';

setup();

async function restrictedThenDeleted(extra?: (spaceId: string, pageId: string) => Promise<void>) {
  const spaceId = await c.space(admin.cookie);
  const title = `Confidential ${Math.random().toString(36).slice(2, 8)}`;
  const pageId = await c.page(admin.cookie, spaceId, title);
  const m = await member(spaceId, 'viewer', 'space-viewer');
  const g = await member(spaceId, undefined, 'page-viewer');
  const e = await member(spaceId, 'editor', 'page-editor');
  await c.restrict(admin.cookie, pageId);
  await c.grant(admin.cookie, pageId, `user/${g.id}`, 'viewer');
  await c.grant(admin.cookie, pageId, `user/${e.id}`, 'editor');

  if (extra) await extra(spaceId, pageId);
  assert.equal((await c.http(`/api/nodes/${pageId}`, 'GET', undefined, { cookie: m.cookie })).status, 404, 'precondition: the restriction hides the page from M');
  c.ok(await c.http(`/api/nodes/${pageId}`, 'DELETE', undefined, { cookie: admin.cookie }), 'manager deletes the page');
  const listed = c.ok(await c.http('/api/trash', 'GET', undefined, { cookie: admin.cookie }), 'manager lists the trash');
  const trashItem = (listed?.items ?? []).find((i: any) => i.title === title);
  assert.ok(trashItem, 'the deleted page must be in the manager\'s trash');

  return { spaceId, title, m, g, e, trashId: trashItem.id as string };
}

const node = (id: string, cookie: string) => c.http(`/api/nodes/${id}`, 'GET', undefined, { cookie });

const pageRead = (id: string, cookie: string) => c.http(`/api/pages/${id}`, 'GET', undefined, { cookie });

async function restoredBy(cookie: string, trashId: string) {
  return c.http(`/api/trash/${trashId}/restore`, 'POST', {}, { cookie });
}

item('T1', 'a restored page stays restricted: a space member without a grant cannot read it', async () => {
  const f = await restrictedThenDeleted();
  const r = c.ok(await restoredBy(admin.cookie, f.trashId), 'control: the manager restores the page');
  const id = r.pageId as string;
  assert.equal((await node(id, admin.cookie)).status, 200, 'control: the manager reads the restored page');
  assert.equal((await node(id, f.m.cookie)).status, 404, 'space viewer without a grant: GET /api/nodes/:id must be 404');
  assert.equal((await pageRead(id, f.m.cookie)).status, 404, 'space viewer without a grant: GET /api/pages/:id must be 404');
});

item('T2', 'a restored page keeps its grants', async () => {
  const f = await restrictedThenDeleted();
  const id = c.ok(await restoredBy(admin.cookie, f.trashId), 'the manager restores the page').pageId as string;
  const g = await node(id, f.g.cookie);
  assert.equal(g.status, 200, 'page viewer G must read the restored page');
  assert.equal(g.body?.role, 'viewer', 'G must keep the viewer role');
  const e = await node(id, f.e.cookie);
  assert.equal(e.status, 200, 'page editor E must read the restored page');
  assert.equal(e.body?.role, 'editor', 'E must keep the editor role');
});

item('T3', 'a restore whose policy the kernel rejects fails and exposes nothing', async () => {
  // X may see and restore trash items (instance admin) but is not a manager
  // of the page, so the kernel rejects re-applying the restriction as X.
  const holder: { x?: c.Person } = {};

  const f = await restrictedThenDeleted(async (spaceId, pageId) => {
    const x = await c.person(admin.cookie, 'second-admin');
    c.ok(await c.http(`/api/users/${x.id}`, 'PATCH', { isAdmin: true }, { cookie: admin.cookie }), 'promote X to instance admin');
    await c.grant(admin.cookie, spaceId, `user/${x.id}`, 'editor');
    await c.grant(admin.cookie, pageId, `user/${x.id}`, 'editor');
    holder.x = x;
  });

  const x = holder.x!;
  const visible = c.ok(await c.http('/api/trash', 'GET', undefined, { cookie: x.cookie }), 'X lists the trash');
  assert.ok((visible?.items ?? []).some((i: any) => i.id === f.trashId), 'precondition: X can see the trash item');
  const r = await restoredBy(x.cookie, f.trashId);
  assert.ok(r.status >= 400 && r.status < 500, `restore whose policy needs a manager must fail, got ${r.status}`);
  const listed = c.ok(await c.http('/api/trash', 'GET', undefined, { cookie: admin.cookie }), 'manager lists the trash');
  assert.ok((listed?.items ?? []).some((i: any) => i.id === f.trashId), 'the failed restore must leave the trash item');

  for (const [who, cookie] of [['M', f.m.cookie], ['X', x.cookie]] as const) {
    const ids = c.ok(await c.http(`/api/nodes?type=page&within=${f.spaceId}`, 'GET', undefined, { cookie }), `${who} lists pages`).ids as string[];

    for (const id of ids) {
      const p = await pageRead(id, cookie);
      assert.ok(!(p.body?.title === f.title), `${who} can read a page with the restored title after the failed restore`);
    }
  }
});
