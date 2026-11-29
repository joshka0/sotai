// Browser cases of FAILURE-LIST.md: the built web client, the real server and the
// real collab socket, with Chromium IndexedDB. Titles start with the case id.
// Expectations come from ADR 0034: after a refusal the work stays on the device,
// is listed as unsynced, shows the read-only reason, and only a fresh connection
// with an accepted checkpoint removes it.
// Retention after a refusal: VF-01 to VF-03, VF-05 to VF-08.
import { test, expect } from '@playwright/test';
import { c } from './wire.ts';
import * as b from './browser.ts';
import { world, leave, setupWorlds } from './browserKit.ts';

setupWorlds();

test('[VF-01] an offline deletion refused after a demotion is kept, shown as refused, and the server keeps its text', async ({ browser }) => {
  const w = await world(browser);
  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(8_000);
  await leave(w); // closing the editor is when the old code deleted the only copy of the deletion
  expect(await b.serverMarkdown(w), 'the server must keep its old text').toContain('before Friday');
  await b.expectRetained(w, local);
  await b.expectRefusalFrame(w);
  await b.expectNoticeAnywhere(w.page, 'the read-only reason must be visible');
});

for (const kind of ['deletion', 'insertion', 'replacement', 'delete-all'] as const) {
  test(`[VF-02] a refused ${kind} keeps its exact local work`, async ({ browser }) => {
    const w = await world(browser);
    const local = await b.demotedEditorReconnects(w, kind);
    await w.page.waitForTimeout(8_000);
    await leave(w);
    await b.expectRetained(w, local, kind);
    expect(await b.serverMarkdown(w), 'the server text must not change').toContain('before Friday');
    await b.expectRefusalFrame(w);
  });
}

test('[VF-03] a headless flush that is refused leaves the dirty record and the stored document', async ({ browser }) => {
  const w = await world(browser);
  await b.openSource(w.page, w.url);
  await b.goOffline(w);
  await b.applyEdit(w.page, 'deletion');
  await b.spaNavigate(w.page, `/s/${w.spaceId}`); // the page is closed: only the sync engine can deliver it
  await w.page.waitForTimeout(1_500);
  const local = await b.retainedText(w.page, w.pageId, w.user.id);
  expect(local, 'harness: the closed page keeps its offline copy').not.toBeNull();
  await b.demote(w);
  await b.goOnline(w);
  await w.page.waitForTimeout(15_000);
  await b.expectRetained(w, local!, 'after the headless flush');
  expect(await b.serverMarkdown(w)).toContain('before Friday');
  await b.expectRefusalFrame(w, 'the real sync engine must get the refusal on its headless socket');
});

test('[VF-05] navigating away and back after a refusal keeps the same local change', async ({ browser }) => {
  const w = await world(browser);
  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(6_000);
  await leave(w);
  await b.spaNavigate(w.page, w.url);
  await w.page.waitForTimeout(6_000);
  await leave(w);
  await b.expectRetained(w, local, 'after leaving and returning');
  expect(await b.serverMarkdown(w)).toContain('before Friday');
  await b.expectRefusalFrame(w);
});

test('[VF-06] a reload as the same owner keeps the snapshot, the dirty entry and the read-only reason', async ({ browser }) => {
  const w = await world(browser);
  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(6_000);
  await leave(w);
  await w.page.reload();
  await w.page.waitForTimeout(8_000);
  await b.expectRetained(w, local, 'after the reload');
  await b.expectRefusalFrame(w);
  await b.expectNoticeAnywhere(w.page, 'the read-only reason must survive the reload');
});

test('[VF-07] a refused edit with the socket still open registers the retained copy before the editor closes', async ({ browser }) => {
  const w = await world(browser);
  await b.openSource(w.page, w.url);
  await b.demote(w);
  await w.page.waitForTimeout(4_500); // the server watcher sees the demotion
  await b.applyEdit(w.page, 'deletion');
  expect(await b.editor(w.page).count(), 'harness: the editor must still be open').toBe(1);
  await expect.poll(async () => b.dirtyFor(await b.stores(w.page), w.pageId).length, { timeout: b.WAIT, message: 'the open session must list the refused page as unsynced while it is still open' }).toBe(1);
});


test('[VF-08] a refused deletion typed during the page-id handoff keeps the recovery copy under its owner', async ({ browser }) => {
  const w = await world(browser);
  const body = 'Handoff gate paragraph about the travel budget approval';
  const deviceId = await b.createOfflineRoot(w, body);
  let release!: () => void;
  const released = new Promise<void>(resolve => { release = resolve; });
  let reached!: () => void;
  const held = new Promise<void>(resolve => { reached = resolve; });
  await w.page.route('**/api/pages', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const response = await route.fetch(); // the server creates the page while the user can still edit ...
    reached();
    await released; // ... and the answer arrives after the demotion and after a deletion typed meanwhile.
    await route.fulfill({ response });
  });
  await b.goOnline(w);
  await held;
  await b.demote(w);
  await b.applyEdit(w.page, 'deletion');
  release();
  await b.expectRefusalFrame(w, 'the new room must refuse the deletion typed during the handoff');
  await w.page.waitForTimeout(10_000);

  const server = await Promise.all((await c.http(`/api/nodes?type=page&within=${encodeURIComponent(w.spaceId)}`, 'GET', undefined, { cookie: w.admin.cookie })).body.ids
    .map((id: string) => c.readMarkdown(w.admin.cookie, id)));

  expect(server.filter((t: string) => t.includes('Handoff gate paragraph')), 'harness: the page was created').toHaveLength(1);
  expect(server.find((t: string) => t.includes('Handoff gate paragraph')), 'the refused deletion must not reach the server').toContain('approval');
  const rooms = await b.allRoomTexts(w.page);
  expect(Object.values(rooms).some(t => t.includes('Handoff gate paragraph') && !t.includes('approval')),
    `a recovery copy with the local deletion must remain; rooms: ${Object.keys(rooms).join(', ')} (device id ${deviceId})`).toBe(true);
  const s = await b.stores(w.page);
  expect(s.dirty.length + s.pages.length, 'the retained work must stay listed as unsynced').toBeGreaterThanOrEqual(1);
});

