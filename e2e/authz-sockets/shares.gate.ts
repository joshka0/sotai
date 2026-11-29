// Items L1-L9 of FAILURE-LIST.md: the share-link socket.
import assert from 'node:assert/strict';
import * as c from './client.ts';
import { admin, item, member, setup, spaceWithPage } from './fixtures.ts';

setup();

item('L1', 'a view link cannot write; an editor in the same room can', async () => {
  const { pageId } = await spaceWithPage();
  const control = await c.joined(pageId, { cookie: admin.cookie }, 'space manager');
  await c.writePersisted({ pageId, managerCookie: admin.cookie, writer: control, label: 'seed' });
  const { token } = await c.link(admin.cookie, pageId);
  const guest = await c.joined(pageId, { share: token }, 'view link');
  await c.until(async () => guest.text === control.text, 5000, 'control: the link socket must receive the page text');
  await c.writeNotPersisted({ pageId, managerCookie: admin.cookie, refused: guest, control, label: 'view-link' });
});

item('L2', 'a link for page A cannot open sibling page B', async () => {
  const { spaceId, pageId: a } = await spaceWithPage('Page A');
  const b = await c.page(admin.cookie, spaceId, 'Page B');
  const { token } = await c.link(admin.cookie, a);
  await c.joined(a, { share: token }, 'control: link opens its own page');
  await c.refusedUpgrade(b, { share: token }, 'link for A on page B');
});

item('L3', 'a link for folder plan cannot open a page in folder plan-b', async () => {
  const spaceId = await c.space(admin.cookie);
  const plan = await c.folder(admin.cookie, spaceId, 'plan');
  const planB = await c.folder(admin.cookie, spaceId, 'plan-b');
  const inside = await c.page(admin.cookie, plan, 'Inside plan');
  const sibling = await c.page(admin.cookie, planB, 'Inside plan-b');
  const { token } = await c.link(admin.cookie, plan);
  await c.joined(inside, { share: token }, 'control: link opens a page in its folder');
  await c.refusedUpgrade(sibling, { share: token }, 'link for plan on a page in plan-b');
});

item('L4', 'a link for page plan cannot open a child of page plan-b', async () => {
  const spaceId = await c.space(admin.cookie);
  const plan = await c.page(admin.cookie, spaceId, 'plan');
  const planB = await c.page(admin.cookie, spaceId, 'plan-b');
  const child = await c.page(admin.cookie, plan, 'Child of plan');
  const otherChild = await c.page(admin.cookie, planB, 'Child of plan-b');
  const { token } = await c.link(admin.cookie, plan);
  await c.joined(child, { share: token }, 'control: link opens a child of its page');
  await c.refusedUpgrade(planB, { share: token }, 'link for plan on page plan-b');
  await c.refusedUpgrade(otherChild, { share: token }, 'link for plan on a child of plan-b');
});

item('L5', 'a link for a folder cannot open a restricted page below it', async () => {
  const spaceId = await c.space(admin.cookie);
  const plan = await c.folder(admin.cookie, spaceId, 'plan');
  const open = await c.page(admin.cookie, plan, 'Open page');
  const closed = await c.page(admin.cookie, plan, 'Restricted page');
  await c.restrict(admin.cookie, closed);
  const { token } = await c.link(admin.cookie, plan);
  await c.joined(open, { share: token }, 'control: link opens an unrestricted page');
  await c.refusedUpgrade(closed, { share: token }, 'link on a restricted page below its folder');
});

item('L6', 'a revoked link closes the open socket and refuses a new one', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const editor = await member(spaceId, 'editor', 'link-creator');
  const l = await c.link(editor.cookie, pageId);
  const guest = await c.joined(pageId, { share: l.token }, 'view link');
  c.ok(await c.http(`/api/share-links/${encodeURIComponent(l.id)}`, 'DELETE', undefined, { cookie: editor.cookie }), 'creator revokes the link');
  assert.ok(await guest.closesWithin(), 'the share socket must close within 3.5 s of the revoke');
  await c.refusedUpgrade(pageId, { share: l.token }, 'revoked link');
});

item('L7', 'an expired link closes the open socket and refuses a new one', async () => {
  const { pageId } = await spaceWithPage();
  const expiresAt = new Date(Date.now() + 8000);
  const l = await c.link(admin.cookie, pageId, expiresAt);
  const guest = await c.joined(pageId, { share: l.token }, 'control: the link opens before its expiry');
  assert.ok(Date.now() < expiresAt.getTime(), 'setup must open the socket before the expiry; rerun on a less loaded machine');
  assert.equal(await guest.closesWithin(expiresAt.getTime() - Date.now() - 500), false, 'the socket must stay open before the expiry');
  assert.ok(await guest.closesWithin(Math.max(0, expiresAt.getTime() - Date.now()) + c.CLOSE_MS), 'the share socket must close within 3.5 s after the expiry');
  await c.refusedUpgrade(pageId, { share: l.token }, 'expired link');
});

item('L8', 'a link stops when its creator loses editor', async () => {
  const { spaceId, pageId } = await spaceWithPage();
  const editor = await member(spaceId, 'editor', 'demoted-creator');
  const l = await c.link(editor.cookie, pageId);
  const guest = await c.joined(pageId, { share: l.token }, 'view link');
  await c.grant(admin.cookie, spaceId, `user/${editor.id}`, 'viewer');
  assert.ok(await guest.closesWithin(), 'the share socket must close within 3.5 s of the creator downgrade');
  await c.refusedUpgrade(pageId, { share: l.token }, 'link of a demoted creator');
});

item('L9', 'no token and no cookie is refused on an unpublished page', async () => {
  const { pageId } = await spaceWithPage();
  await c.joined(pageId, { cookie: admin.cookie }, 'control: the space manager');
  await c.refusedUpgrade(pageId, {}, 'anonymous without a link');
});
