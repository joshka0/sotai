// Items A1-A5 of FAILURE-LIST.md: share links created or revoked by agents.
import assert from 'node:assert/strict';
import * as c from './client.ts';
import { admin, item, member, setup, spaceWithPage } from './fixtures.ts';

setup();

async function linkCount(cookie: string, pageId: string) {
  const body = c.ok(await c.http(`/api/pages/${pageId}/shares`, 'GET', undefined, { cookie }), 'list share links');
  assert.ok(Array.isArray(body?.shares), 'share list must be an array');

  return body.shares.length as number;
}

const revokeLink = (id: string, auth: c.Auth) => c.http(`/api/share-links/${encodeURIComponent(id)}`, 'DELETE', undefined, auth);

const refusedStatus = (status: number, label: string) =>
  assert.ok([403, 404].includes(status), `${label}: expected 403 or 404, got ${status}`);

item('A1', 'an agent with a viewer ceiling cannot create a share link', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const editor = await member(spaceId, 'editor', 'agent-owner');
  const reader = await c.agent(editor.cookie, 'viewer');
  const before = await linkCount(editor.cookie, pageId);
  const r = await c.createLink({ token: reader.token }, pageId);
  assert.equal(r.status, 403, `viewer-ceiling agent: expected 403 forbidden, got ${r.status}`);
  assert.equal(await linkCount(editor.cookie, pageId), before, 'the refused create must not add a link');
  const writer = await c.agent(editor.cookie, 'editor');
  const control = await c.createLink({ token: writer.token }, pageId);
  assert.equal(control.status, 201, `control: an editor-ceiling agent of the same user must create a link, got ${control.status}`);
});

item('A2', 'a link created by an agent belongs to the owning user', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const editor = await member(spaceId, 'editor', 'agent-owner');
  const writer = await c.agent(editor.cookie, 'editor');
  const l = c.ok(await c.createLink({ token: writer.token }, pageId), 'agent creates a link');
  c.ok(await c.http(`/api/agents/${writer.id}`, 'DELETE', undefined, { cookie: editor.cookie }), 'owner revokes the agent');
  await c.joined(pageId, { share: l.token }, 'rule 49: the link survives the agent revoke');
  // Rule 45: the creator may revoke. The owner is only an editor, so this
  // succeeds only when the link records the owner as its creator.
  c.ok(await revokeLink(l.id, { cookie: editor.cookie }), 'the owning user revokes the link as its creator');
  await c.refusedUpgrade(pageId, { share: l.token }, 'link revoked by its recorded creator');
});

item('A3', 'an agent of another editor cannot revoke a link', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const creator = await member(spaceId, 'editor', 'link-creator');
  const other = await member(spaceId, 'editor', 'other-editor');
  const l = await c.link(creator.cookie, pageId);
  const a = await c.agent(other.cookie, 'editor');
  refusedStatus((await revokeLink(l.id, { token: a.token })).status, 'agent of a non-creator editor');
  await c.joined(pageId, { share: l.token }, 'the link must still work after the refused revoke');
});

item('A4', 'an agent of a space manager cannot revoke another user\'s link', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const creator = await member(spaceId, 'editor', 'link-creator');
  const manager = await member(spaceId, 'manager', 'space-manager');
  const l = await c.link(creator.cookie, pageId);
  const a = await c.agent(manager.cookie, 'editor');
  refusedStatus((await revokeLink(l.id, { token: a.token })).status, 'agent of a manager');
  await c.joined(pageId, { share: l.token }, 'the link must still work after the refused revoke');
  c.ok(await revokeLink(l.id, { cookie: manager.cookie }), 'control: the manager in person may revoke (rule 45)');
  await c.refusedUpgrade(pageId, { share: l.token }, 'link revoked by the manager');
});

item('A5', 'a share-link create with an unknown body field answers 400 (contract decision 12)', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const editor = await member(spaceId, 'editor', 'strict-body');
  const before = await linkCount(editor.cookie, pageId);

  for (const body of [{ mode: 'edit' }, { note: 'x' }]) {
    const r = await c.createLink({ cookie: editor.cookie }, pageId, body);
    assert.equal(r.status, 400, `${JSON.stringify(body)}: expected 400, got ${r.status}`);
    assert.equal(r.body?.reason, 'invalid', `${JSON.stringify(body)}: expected reason invalid`);
  }

  assert.equal(await linkCount(editor.cookie, pageId), before, 'the refused creates must not add a link');
  assert.equal((await c.createLink({ cookie: editor.cookie }, pageId, {})).status, 201, 'control: the same editor creates a link with a valid body');
});

item('A6', 'an agent may revoke its owner\'s link within its ceiling (contract decision 13)', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const owner = await member(spaceId, 'editor', 'link-owner');
  const reader = await c.agent(owner.cookie, 'viewer');
  const writer = await c.agent(owner.cookie, 'editor');
  const l = await c.link(owner.cookie, pageId);
  refusedStatus((await revokeLink(l.id, { token: reader.token })).status, 'viewer-ceiling agent of the creator');
  await c.joined(pageId, { share: l.token }, 'the link must still work after the refused revoke');
  c.ok(await revokeLink(l.id, { token: writer.token }), 'editor-ceiling agent of the creator revokes the link');
  await c.refusedUpgrade(pageId, { share: l.token }, 'link revoked by its owner\'s agent');
});
