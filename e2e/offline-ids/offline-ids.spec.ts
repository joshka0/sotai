// Each case is one item of FAILURE-LIST.md; the title starts with its number.
import { test, expect, type Page, type Route } from '@playwright/test';
import * as h from './harness.js';
import { settleMs } from './env.js';

test.beforeEach(async () => { await h.reset(); });

// Close every context a case opened, so no page outlives its server instance.
const contexts: import('@playwright/test').BrowserContext[] = [];

test.afterEach(async () => { for (const c of contexts.splice(0)) await c.close(); });

async function world(browser: import('@playwright/test').Browser, opts: { idbSwitch?: boolean } = {}) {
  const a = await h.admin();
  const spaceId = await h.space(a);
  const context = await browser.newContext();
  contexts.push(context);

  if (opts.idbSwitch) await h.installIndexedDbSwitch(context);
  await h.signedIn(context, a);
  const page = await context.newPage();

  return { a, spaceId, context, page };
}

/** The single-page flow every store case starts from: create offline, type, go online, wait for the server page. */
async function syncedOfflinePage(page: Page, a: h.Actor, spaceId: string) {
  const body = h.marker('body');
  await h.openSpaceThenGoOffline(page, spaceId);
  const deviceId = await h.createOfflineRoot(page, spaceId, body);
  await h.goOnline(page);
  const serverId = await h.oneServerPage(a, spaceId, body);

  return { body, deviceId, serverId };
}

const isCreate = (route: Route) => route.request().method() === 'POST';

test('[01] an offline page syncs under a new server id with its title and text', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const body = h.marker('body');
  const title = h.marker('title');
  await h.openSpaceThenGoOffline(page, spaceId);
  const deviceId = await h.createOfflineRoot(page, spaceId, body);
  // The page title is its H1; extend the first line with a marker.
  await h.editor(page).click();
  await page.keyboard.press('ControlOrMeta+Home');
  await page.keyboard.press('End');
  await page.keyboard.type(` ${title}`, { delay: 5 });
  await page.waitForTimeout(1000);
  await h.goOnline(page);
  const serverId = await h.oneServerPage(a, spaceId, body);
  expect(serverId, 'the server must pick a new id (rule 57)').not.toBe(deviceId);
  await h.waitForServerText(a, serverId, title);
  const meta = (await h.http(`/api/pages/${serverId}`, 'GET', undefined, a.cookie)).body;
  expect(meta.title, 'server title must be the offline title').toContain(title);
});

test('[02] the server answers 404 for the device id, also to its creator', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const { deviceId } = await syncedOfflinePage(page, a, spaceId);
  const r = await h.http(`/api/pages/${deviceId}`, 'GET', undefined, a.cookie);
  expect(r.status).toBe(404);
  expect(await h.pageIds(a, spaceId), 'lookup must not list the device id').not.toContain(deviceId);
});

test('[03] text typed before, during and after the in-flight create reaches the server once', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const before = h.marker('before'), during = h.marker('during'), after = h.marker('after');
  let release!: () => void;
  const released = new Promise<void>(resolve => { release = resolve; });
  let held!: () => void;
  const reached = new Promise<void>(resolve => { held = resolve; });
  await page.route('**/api/pages', async route => {
    if (!isCreate(route)) return route.continue();
    held();
    await released;
    await route.continue();
  });
  await h.openSpaceThenGoOffline(page, spaceId);
  await h.createOfflineRoot(page, spaceId, before);
  await h.goOnline(page);
  await reached;
  await h.typeAtEnd(page, ` ${during}`);
  const answered = page.waitForResponse(r => r.url().endsWith('/api/pages') && r.request().method() === 'POST');
  release();
  await answered;
  await h.typeAtEnd(page, ` ${after}`);
  const serverId = await h.oneServerPage(a, spaceId, before);
  await h.waitForServerText(a, serverId, during);
  await h.waitForServerText(a, serverId, after);
  const text = await h.pageText(a, serverId);

  for (const m of [before, during, after]) expect(h.count(text, m), `${m} must appear exactly once`).toBe(1);
});

test('[04] text typed after the swap reaches the server without a reload', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const { serverId } = await syncedOfflinePage(page, a, spaceId);
  await page.evaluate(() => { (window as any).__offlineGateDocument = true; });
  const later = h.marker('later');
  await h.typeAtEnd(page, ` ${later}`);
  await h.waitForServerText(a, serverId, later);
  expect(await page.evaluate(() => (window as any).__offlineGateDocument), 'the tab must not have reloaded').toBe(true);
});

test('[05] an offline parent and child sync with the child under the parent server id', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const parentText = h.marker('parent'), childText = h.marker('child');
  await h.openSpaceThenGoOffline(page, spaceId);
  const parentDevice = await h.createOfflineRoot(page, spaceId, parentText);
  const childDevice = await h.createOfflineChild(page, spaceId, parentDevice, childText);
  await h.goOnline(page);
  const parentServer = await h.oneServerPage(a, spaceId, parentText);
  const childServer = await h.oneServerPage(a, spaceId, childText);
  expect(parentServer).not.toBe(parentDevice);
  expect(childServer).not.toBe(childDevice);
  expect(await h.pageIds(a, parentServer), 'the child must sit under the parent server id').toContain(childServer);
  expect((await h.http(`/api/pages/${parentDevice}`, 'GET', undefined, a.cookie)).status).toBe(404);
});

test('[06] a lost create answer is retried with the same key and leaves one page', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const keys: string[] = [];
  let first = true;
  await page.route('**/api/pages', async route => {
    if (!isCreate(route)) return route.continue();
    keys.push(String(route.request().postDataJSON()?.retryKey));

    if (!first) return route.continue();
    first = false;
    await route.fetch(); // The server commits the page ...
    await route.abort('connectionreset'); // ... and the answer is lost.
  });
  const body = h.marker('lost');
  await h.openSpaceThenGoOffline(page, spaceId);
  const deviceId = await h.createOfflineRoot(page, spaceId, body);
  await h.goOnline(page);
  await expect.poll(() => keys.length, { timeout: settleMs, message: 'the client must retry the create' }).toBeGreaterThanOrEqual(2);
  expect(new Set(keys).size, `every retry must reuse the first retry key: ${keys.join(', ')}`).toBe(1);
  const serverId = await h.oneServerPage(a, spaceId, body);
  await expect(page.locator(`[data-tree-page-id="${serverId}"]`)).toHaveCount(1, { timeout: settleMs });
  await expect(page.locator(`[data-tree-page-id="${deviceId}"]`)).toHaveCount(0, { timeout: settleMs });
});

test('[07] the same actor and retry key answer 201 then 200 with one page id', async () => {
  const a = await h.admin();
  const spaceId = await h.space(a);
  const key = `01GATE${Date.now()}`.padEnd(26, 'X').slice(0, 26);
  const body = { space: spaceId, parentPath: '', title: 'Retry key page', kind: 'doc', retryKey: key };
  const first = await h.http('/api/pages', 'POST', body, a.cookie);
  const second = await h.http('/api/pages', 'POST', body, a.cookie);
  expect(first.status).toBe(201);
  expect(second.status).toBe(200);
  expect(second.body.id).toBe(first.body.id);
  const titles = await Promise.all((await h.pageIds(a, spaceId)).map(async id => (await h.http(`/api/pages/${id}`, 'GET', undefined, a.cookie)).body.title));
  expect(titles.filter(t => t === 'Retry key page'), 'the repeat must create nothing').toHaveLength(1);
});

test('[08] another actor with the same retry key gets a different new page', async () => {
  const a = await h.admin();
  const spaceId = await h.space(a);
  const b = await h.member(a, spaceId, 'editor');
  const key = `01GATE${Date.now()}`.padEnd(26, 'Y').slice(0, 26);
  const body = { space: spaceId, parentPath: '', title: 'Shared key page', kind: 'doc', retryKey: key };
  const mine = await h.http('/api/pages', 'POST', body, a.cookie);
  const theirs = await h.http('/api/pages', 'POST', body, b.cookie);
  expect(mine.status).toBe(201);
  expect(theirs.status).toBe(201);
  expect(theirs.body.id).not.toBe(mine.body.id);
  expect(JSON.stringify(theirs.body)).not.toContain(mine.body.id);
});

test('[09] a reload right after the create answer settles with one server page', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  let first = true;
  let reloaded!: Promise<unknown>;
  await page.route('**/api/pages', async route => {
    if (!isCreate(route) || !first) return route.continue();
    first = false;
    const response = await route.fetch();
    await route.fulfill({ response });
    reloaded = page.reload(); // before the swap can finish
  });
  const body = h.marker('reload');
  await h.openSpaceThenGoOffline(page, spaceId);
  const deviceId = await h.createOfflineRoot(page, spaceId, body);
  await h.goOnline(page);
  await expect.poll(() => !first, { timeout: settleMs, message: 'the create must reach the server' }).toBe(true);
  await reloaded;
  const serverId = await h.oneServerPage(a, spaceId, body);
  await expect(page.locator(`[data-tree-page-id="${deviceId}"]`)).toHaveCount(0, { timeout: settleMs });
  await expect(page.locator(`[data-tree-page-id="${serverId}"]`)).toHaveCount(1, { timeout: settleMs });
  await expect.poll(async () => h.mentions((await h.clientStores(page, a.id)).pages, deviceId), { timeout: settleMs }).toBe(false);
});

test('[10] an IndexedDB failure during the swap loses no text and makes no duplicate', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser, { idbSwitch: true });
  const body = h.marker('idb');
  // Writes start failing when the create leaves the browser, so they fail during the swap.
  await page.route('**/api/pages', async route => {
    if (isCreate(route)) await h.failIndexedDb(page, true);
    await route.continue();
  });
  await h.openSpaceThenGoOffline(page, spaceId);
  await h.createOfflineRoot(page, spaceId, body);
  const answered = page.waitForResponse(r => r.url().endsWith('/api/pages') && r.request().method() === 'POST', { timeout: settleMs });
  await h.goOnline(page);
  await answered;
  await page.waitForTimeout(3000);
  await h.failIndexedDb(page, false);
  await page.reload();
  const serverId = await h.oneServerPage(a, spaceId, body);
  await h.waitForServerText(a, serverId, body);
});

test('[11] no dirty entry names the device id after the client settles', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const { deviceId } = await syncedOfflinePage(page, a, spaceId);
  await expect.poll(async () => h.mentions((await h.clientStores(page, a.id)).dirty, deviceId), { timeout: settleMs, message: 'dirty queue still names the device id' }).toBe(false);
});

test('[12] no local page record names the device id after the client settles', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const { deviceId } = await syncedOfflinePage(page, a, spaceId);
  await expect.poll(async () => h.mentions((await h.clientStores(page, a.id)).pages, deviceId), { timeout: settleMs, message: 'local page store still names the device id' }).toBe(false);
});

test('[13] no y-indexeddb room is named for the device id; a remaining room is the server id', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const { body, deviceId, serverId } = await syncedOfflinePage(page, a, spaceId);
  await expect.poll(async () => (await h.clientStores(page, a.id)).databases.filter(name => name.includes(deviceId)), { timeout: settleMs, message: 'a database is still named for the device id' }).toEqual([]);
  const room = await h.roomText(page, `sotai-y2:${JSON.stringify([a.id, serverId])}`);

  if (room !== null) expect(room, 'the server-id room must hold the offline text').toContain(body);
});

test('[14] the rendered tree shows the page once under its server id and never the device id', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const { deviceId, serverId } = await syncedOfflinePage(page, a, spaceId);
  await expect(page.locator(`[data-tree-page-id="${serverId}"]`)).toHaveCount(1, { timeout: settleMs });
  await expect(page.locator(`[data-tree-page-id="${deviceId}"]`)).toHaveCount(0, { timeout: settleMs });
  await expect.poll(() => page.evaluate(id => document.documentElement.outerHTML.includes(id), deviceId), { timeout: settleMs, message: 'the rendered app still shows the device id' }).toBe(false);
});

test('[15] the open URL changes to the server id without a reload, and the new URL reopens the page', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const body = h.marker('url');
  await h.openSpaceThenGoOffline(page, spaceId);
  const deviceId = await h.createOfflineRoot(page, spaceId, body);
  await page.evaluate(() => { (window as any).__offlineGateDocument = true; });
  await h.goOnline(page);
  const serverId = await h.oneServerPage(a, spaceId, body);
  await expect(page, 'the address bar must name the server id').toHaveURL(new RegExp(`/p/${serverId}`), { timeout: settleMs });
  expect(page.url()).not.toContain(deviceId);
  expect(await page.evaluate(() => (window as any).__offlineGateDocument), 'the swap must not reload the tab').toBe(true);
  await expect(h.editor(page), 'the editor must stay open').toBeVisible();
  await page.reload();
  await expect(h.content(page)).toContainText(body, { timeout: settleMs });
});

test('[16] an offline board opens under its server id after the swap', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const warm = await h.http('/api/pages', 'POST', { space: spaceId, parentPath: '', title: 'Online board', kind: 'board' }, a.cookie);
  expect(warm.status).toBe(201);
  const warmId: string = warm.body.id;
  await page.goto(`/s/${spaceId}/p/${warmId}`);
  await expect(page.locator('.excalidraw')).toBeVisible({ timeout: settleMs });
  await page.waitForLoadState('networkidle');
  // A new space already holds its template home page: only a page that is new after this point is the board.
  const knownIds = await h.pageIds(a, spaceId);
  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'New page at the space root' }).click();
  await page.getByRole('menuitem', { name: 'New whiteboard', exact: true }).click();
  await expect(page).not.toHaveURL(new RegExp(`/p/${warmId}$`));
  await expect(page).toHaveURL(new RegExp(`/s/${spaceId}/p/[0-9A-Z]{26}`));
  const deviceId = h.pageIdFromUrl(page.url());
  expect(deviceId).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  await expect(page.locator('.excalidraw')).toBeVisible({ timeout: settleMs });
  await page.evaluate(() => { Reflect.set(window, '__offlineGateBoard', true); });
  await h.goOnline(page);
  let serverId = '';
  await expect.poll(async () => {
    const ids = (await h.pageIds(a, spaceId)).filter(id => !knownIds.includes(id));

    if (ids.length === 1) serverId = ids[0];

    return ids.length;
  }, { timeout: settleMs }).toBe(1);
  expect(serverId).not.toBe(deviceId);
  const payload = await h.http(`/api/pages/${serverId}`, 'GET', undefined, a.cookie);
  expect(payload.status).toBe(200);
  expect(payload.body).toMatchObject({ id: serverId, kind: 'board' });
  expect(payload.body.svg).toContain('<svg');
  expect(JSON.stringify(payload.body)).not.toContain(deviceId);
  expect((await h.http(`/api/pages/${deviceId}`, 'GET', undefined, a.cookie)).status).toBe(404);
  await expect(page).toHaveURL(new RegExp(`/p/${serverId}$`), { timeout: settleMs });
  expect(await page.evaluate(() => Reflect.get(window, '__offlineGateBoard')), 'the board swap must not reload the tab').toBe(true);
  await expect(page.locator(`[data-tree-page-id="${deviceId}"]`)).toHaveCount(0);
  const row = page.locator(`[data-tree-page-id="${serverId}"]`);
  await expect(row).toHaveCount(1, { timeout: settleMs });
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/p/${serverId}$`));
  await expect(page.locator('.excalidraw')).toBeVisible({ timeout: settleMs });
  await expect.poll(() => page.evaluate(id => document.documentElement.outerHTML.includes(id), deviceId), { timeout: settleMs }).toBe(false);
  await page.reload();
  await expect(page.locator('.excalidraw')).toBeVisible({ timeout: settleMs });
  expect(page.url()).not.toContain(deviceId);
});

test('[17] a second user sees the page only under its server id', async ({ browser }) => {
  const { a, spaceId, page } = await world(browser);
  const b = await h.member(a, spaceId, 'viewer');
  const { body, deviceId, serverId } = await syncedOfflinePage(page, a, spaceId);
  expect((await h.http(`/api/pages/${deviceId}`, 'GET', undefined, b.cookie)).status).toBe(404);
  const visible = await h.pageIds(b, spaceId);
  expect(visible).toContain(serverId);
  expect(visible).not.toContain(deviceId);
  const tree = await h.http(`/api/spaces/${spaceId}/tree`, 'GET', undefined, b.cookie);
  expect(tree.status).toBe(200);
  expect(JSON.stringify(tree.body)).not.toContain(deviceId);
  const context = await browser.newContext();
  contexts.push(context);
  await h.signedIn(context, b);
  const second = await context.newPage();
  await second.goto(`/s/${spaceId}/p/${serverId}`);
  await expect(h.content(second)).toContainText(body, { timeout: settleMs });
  expect(await second.evaluate(id => document.documentElement.outerHTML.includes(id), deviceId)).toBe(false);
});
