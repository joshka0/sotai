// Items S1-S7 of FAILURE-LIST.md: the collaboration socket of signed-in users.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import * as c from './client.ts';
import { admin, item, member, setup, spaceWithPage } from './fixtures.ts';

setup();

item('S1', 'a signed-in user with no grant on a private space is refused', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const outsider = await member(spaceId, undefined, 'outsider');
  await c.joined(pageId, { cookie: admin.cookie }, 'control: the space manager');
  await c.refusedUpgrade(pageId, { cookie: outsider.cookie }, 'user without a grant');
});

item('S2', 'a viewer cannot write; an editor in the same room can', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const viewer = await member(spaceId, 'viewer', 'viewer');
  const editor = await member(spaceId, 'editor', 'editor');
  const v = await c.joined(pageId, { cookie: viewer.cookie }, 'viewer');
  const e = await c.joined(pageId, { cookie: editor.cookie }, 'editor');
  await c.writeNotPersisted({ pageId, managerCookie: admin.cookie, refused: v, control: e, label: 'viewer' });
});

item('S3', 'revoking the grant closes the open socket and refuses a new one', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const u = await member(spaceId, 'viewer', 'revoked');
  const other = await member(spaceId, undefined, 'bystander');
  const live = await c.joined(pageId, { cookie: u.cookie }, 'viewer');
  // Control: a change that does not touch this user leaves the socket open.
  await c.grant(admin.cookie, spaceId, `user/${other.id}`, 'viewer');
  assert.equal(await live.closesWithin(1500), false, 'control: an unrelated grant must not close the socket');
  await c.revoke(admin.cookie, spaceId, `user/${u.id}`);
  assert.ok(await live.closesWithin(), 'the socket must close within 3.5 s of the revoke');
  await c.refusedUpgrade(pageId, { cookie: u.cookie }, 'after revoke');
});

item('S4', 'disabling the user closes the open socket and refuses a new one', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const u = await member(spaceId, 'editor', 'disabled');
  const live = await c.joined(pageId, { cookie: u.cookie }, 'editor');
  await c.disable(admin.cookie, u.id);
  assert.ok(await live.closesWithin(), 'the socket must close within 3.5 s of the disable');
  await c.refusedUpgrade(pageId, { cookie: u.cookie }, 'after disable');
});

item('S5', 'restricting the page closes the open socket of a space-level reader', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const u = await member(spaceId, 'editor', 'restricted');
  const live = await c.joined(pageId, { cookie: u.cookie }, 'editor');
  await c.restrict(admin.cookie, pageId);
  assert.ok(await live.closesWithin(), 'the socket must close within 3.5 s of the restrict');
  await c.refusedUpgrade(pageId, { cookie: u.cookie }, 'after restrict');
  await c.joined(pageId, { cookie: admin.cookie }, 'control: the space manager keeps access (rule 21)');
});

item('S6', 'removing the only group that gives read closes the open socket', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const manager = await member(spaceId, undefined, 'group-manager');
  const u = await member(spaceId, undefined, 'group-reader');
  const key = `readers-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  c.ok(await c.http('/api/groups', 'POST', { key, name: key }, { cookie: admin.cookie }), 'create group');
  c.ok(await c.http(`/api/groups/${key}/managers/${manager.id}`, 'PUT', undefined, { cookie: admin.cookie }), 'appoint group manager');
  c.ok(await c.http(`/api/groups/${key}/members/user/${u.id}`, 'PUT', undefined, { cookie: manager.cookie }), 'add member');
  await c.grant(admin.cookie, spaceId, `group/${key}`, 'viewer');
  const live = await c.joined(pageId, { cookie: u.cookie }, 'group reader');
  c.ok(await c.http(`/api/groups/${key}/members/user/${u.id}`, 'DELETE', undefined, { cookie: manager.cookie }), 'remove member');
  assert.ok(await live.closesWithin(), 'the socket must close within 3.5 s of the membership removal');
  await c.refusedUpgrade(pageId, { cookie: u.cookie }, 'after membership removal');
});

item('S7', 'a downgrade from editor to viewer stops writes on the open socket', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const u = await member(spaceId, 'editor', 'downgraded');
  const live = await c.joined(pageId, { cookie: u.cookie }, 'editor');
  const control = await c.joined(pageId, { cookie: admin.cookie }, 'space manager');
  await c.writePersisted({ pageId, managerCookie: admin.cookie, writer: live, label: 'before downgrade' });
  await c.grant(admin.cookie, spaceId, `user/${u.id}`, 'viewer');
  await delay(500);
  // Rule 43 allows a close or a downgrade. A closed socket cannot write; an
  // open one must not persist the write.
  await c.writeNotPersisted({ pageId, managerCookie: admin.cookie, refused: live, control, label: 'after downgrade' });
});
