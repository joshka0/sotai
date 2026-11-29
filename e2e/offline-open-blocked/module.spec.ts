// Cases of FAILURE-LIST.md that need to call the offline stores directly. The
// page serves the real web/src/app/offline/db.ts through Vite; the old tab and
// every browser behaviour are real Chromium IndexedDB. The title starts with
// the case number.
import { test, expect, type BrowserContext, type Page } from '@playwright/test';
import { legacyDirty, legacyPage, openOldTab, readDatabase, seedLegacyDatabase } from './oldTab.js';

const BLANK = '/blank.html';

const SETTLE_MS = 2000;

interface Outcome { settled: boolean; ms: number; value?: unknown; error?: string }

type Call = 'getAll' | 'put' | 'delete';

interface Row { id: string; note: string; ownerId?: string }

/** Counts every indexedDB.open the page makes, so a case can see that a call opened again. */
async function newContext(browser: import('@playwright/test').Browser): Promise<BrowserContext> {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    const w = window as unknown as { __opens: Array<{ name: string; version: number | undefined }> };
    w.__opens = [];
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (name: string, version?: number) {
      w.__opens.push({ name, version });

      return open.call(this, name, version as number);
    };
  });

  return context;
}

async function harness(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto('/index.html');
  await page.waitForFunction(() => 'offline' in window);

  return page;
}

/** Runs one store call in the page and reports whether it settled within `SETTLE_MS`. */
async function call(page: Page, store: 'pages' | 'dirty' | 'fresh-pages' | 'fresh-dirty', op: Call, arg?: Row | string): Promise<Outcome> {
  return page.evaluate(async ([storeName, operation, argument, limit]) => {
    const offline = (window as any).offline;
    const target = storeName.startsWith('fresh-') ? offline.fresh(storeName.slice(6)) : offline[storeName];
    const started = performance.now();

    const work = target[operation as string](argument).then(
      (value: unknown) => ({ settled: true, value } as const),
      (error: unknown) => ({ settled: true, error: String(error) } as const));

    const timeout = new Promise<{ settled: false }>(resolve => setTimeout(() => resolve({ settled: false }), limit as number));
    const result = await Promise.race([work, timeout]);

    return { ...result, ms: Math.round(performance.now() - started) } as Outcome;
  }, [store, op, arg, SETTLE_MS] as const);
}

function expectSettled(outcome: Outcome, label: string) {
  expect(outcome.settled, `${label} did not settle within ${SETTLE_MS} ms: it waits for the old tab`).toBe(true);
  expect(outcome.error, `${label} rejected instead of falling back to memory`).toBeUndefined();
}

const note = (id: string): Row => ({ id, note: `Meeting notes ${id}` });

const databaseVersion = (page: Page) =>
  page.evaluate(async () => (await indexedDB.databases()).find(d => d.name === 'folio-offline')?.version ?? null);

test('[02] with an old tab holding version 1, getAll, put and delete on both stores settle within 2 s', async ({ browser }) => {
  const context = await newContext(browser);
  await openOldTab(context, BLANK);
  const page = await harness(context);
  const record = note('page-02');

  for (const store of ['pages', 'dirty'] as const) {
    expectSettled(await call(page, store, 'getAll'), `${store}.getAll`);
    expectSettled(await call(page, store, 'put', record), `${store}.put`);
    expectSettled(await call(page, store, 'delete', record.id), `${store}.delete`);
  }

  await context.close();
});

test('[03] with an old tab holding version 1, the second store, a retry and a later store object settle within 2 s', async ({ browser }) => {
  const context = await newContext(browser);
  await openOldTab(context, BLANK);
  const page = await harness(context);
  expectSettled(await call(page, 'pages', 'getAll'), 'first store, first call');
  // The failure list: a blocked request must not be followed by a second open request that waits behind it.
  expectSettled(await call(page, 'dirty', 'getAll'), 'second store');
  expectSettled(await call(page, 'pages', 'getAll'), 'retry on the first store');
  expectSettled(await call(page, 'fresh-pages', 'getAll'), 'a store object made later (a later page navigation)');
  expectSettled(await call(page, 'fresh-dirty', 'put', note('page-03')), 'a second store object made later');
  await context.close();
});

test('[04] while blocked, a write made in the tab stays readable in the same tab', async ({ browser }) => {
  const context = await newContext(browser);
  await openOldTab(context, BLANK);
  const page = await harness(context);
  const record = note('page-04');
  expectSettled(await call(page, 'pages', 'put', record), 'pages.put');
  expectSettled(await call(page, 'dirty', 'put', { ...record, id: 'dirty-04' }), 'dirty.put');
  const pages = await call(page, 'pages', 'getAll');
  const dirty = await call(page, 'dirty', 'getAll');
  expectSettled(pages, 'pages.getAll');
  expectSettled(dirty, 'dirty.getAll');
  expect((pages.value as Row[]).map(r => r.id)).toContain('page-04');
  expect((dirty.value as Row[]).map(r => r.id)).toContain('dirty-04');
  await context.close();
});

test('[05] when the old tab closes, the pending upgrade completes and legacy records stay', async ({ browser }) => {
  const context = await newContext(browser);
  const old = await openOldTab(context, BLANK);
  const page = await harness(context);
  expectSettled(await call(page, 'pages', 'getAll'), 'pages.getAll while blocked');
  expectSettled(await call(page, 'dirty', 'getAll'), 'dirty.getAll while blocked');
  expect(await databaseVersion(page), 'the old tab still holds version 1').toBe(1);
  await old.close();
  await expect.poll(() => databaseVersion(page), { message: 'the upgrade to version 2 must complete once the old tab is gone', timeout: 10_000 }).toBe(2);
  const reader = await context.newPage();
  await reader.goto(BLANK);
  const state = await readDatabase(reader);
  expect(state.version).toBe(2);
  expect(state.stores).toEqual(expect.arrayContaining(['owned-pages', 'owned-dirty', 'pages', 'dirty']));
  expect(state.pages, 'legacy pages record').toEqual([legacyPage]);
  expect(state.dirty, 'legacy dirty record').toEqual([legacyDirty]);
  await context.close();
});

test('[06] a blocked request that later succeeds leaves no connection that blocks a third tab', async ({ browser }) => {
  const context = await newContext(browser);
  const old = await openOldTab(context, BLANK);
  const page = await harness(context);
  await call(page, 'pages', 'getAll');
  await call(page, 'dirty', 'getAll');
  await old.close();
  await expect.poll(() => databaseVersion(page), { timeout: 10_000 }).toBe(2);
  const third = await context.newPage();
  await third.goto(BLANK);

  const upgrade = await third.evaluate(() => new Promise<{ blocked: boolean; version?: number; error?: string }>(resolve => {
    let blocked = false;
    const timer = setTimeout(() => resolve({ blocked, error: 'no result in 5 s' }), 5000);
    const request = indexedDB.open('folio-offline', 3);
    request.onblocked = () => { blocked = true; };

    request.onupgradeneeded = () => { /* an upgrade with no new store is enough */ };

    request.onsuccess = () => { clearTimeout(timer); const version = request.result.version; request.result.close(); resolve({ blocked, version }); };

    request.onerror = () => { clearTimeout(timer); resolve({ blocked, error: String(request.error) }); };
  }));

  expect(upgrade.error, 'the third tab could not upgrade').toBeUndefined();
  expect(upgrade.blocked, 'a connection from the late success still holds the database').toBe(false);
  expect(upgrade.version).toBe(3);
  await context.close();
});

test('[07] without an old tab, version 2 opens, legacy records stay, and written data is read back after a reload', async ({ browser }) => {
  const context = await newContext(browser);
  await seedLegacyDatabase(context, BLANK);
  const page = await harness(context);
  const before = await call(page, 'pages', 'getAll');
  expectSettled(before, 'pages.getAll');
  expect((before.value as Row[]).map(r => r.id), 'the legacy page record is listed').toContain(legacyPage.id);
  const record = note('page-07');
  expectSettled(await call(page, 'pages', 'put', record), 'pages.put');
  expectSettled(await call(page, 'dirty', 'put', { ...record, id: 'dirty-07' }), 'dirty.put');
  await page.reload();
  await page.waitForFunction(() => 'offline' in window);
  const pages = await call(page, 'pages', 'getAll');
  const dirty = await call(page, 'dirty', 'getAll');
  expect((pages.value as Row[]).map(r => r.id).sort()).toEqual([legacyPage.id, 'page-07']);
  expect((dirty.value as Row[]).map(r => r.id).sort()).toEqual(['dirty-07', legacyDirty.id]);
  const reader = await context.newPage();
  await reader.goto(BLANK);
  const state = await readDatabase(reader);
  expect(state.version).toBe(2);
  expect(state.stores).toEqual(expect.arrayContaining(['owned-pages', 'owned-dirty', 'pages', 'dirty']));
  expect(state.pages).toEqual([legacyPage]);
  expect(state.ownedPages).toEqual([{ key: 'page-07', value: record }]);
  await context.close();
});

test('[08] a newer tab that requests a higher version gets through, and the next store call opens again', async ({ browser }) => {
  const context = await newContext(browser);
  const page = await harness(context);
  const record = note('page-08');
  expectSettled(await call(page, 'pages', 'put', record), 'pages.put');
  const opensBefore = await page.evaluate(() => (window as any).__opens.length as number);
  const newer = await context.newPage();
  await newer.goto(BLANK);

  const upgrade = await newer.evaluate(() => new Promise<{ blocked: boolean; version?: number; error?: string }>(resolve => {
    let blocked = false;
    const timer = setTimeout(() => resolve({ blocked, error: 'no result in 5 s' }), 5000);
    const request = indexedDB.open('folio-offline', 3);
    request.onblocked = () => { blocked = true; };

    request.onupgradeneeded = () => request.result.createObjectStore('from-newer-tab');
    request.onsuccess = () => { clearTimeout(timer); const version = request.result.version; request.result.close(); resolve({ blocked, version }); };

    request.onerror = () => { clearTimeout(timer); resolve({ blocked, error: String(request.error) }); };
  }));

  expect(upgrade.error, 'the newer tab could not upgrade').toBeUndefined();
  expect(upgrade.blocked, 'the current tab kept its connection open on versionchange').toBe(false);
  expect(upgrade.version).toBe(3);
  const after = await call(page, 'pages', 'getAll');
  expectSettled(after, 'pages.getAll after the newer tab upgraded');
  expect((after.value as Row[]).map(r => r.id), 'the earlier write is still readable').toContain('page-08');
  const next = await call(page, 'dirty', 'getAll');
  expectSettled(next, 'dirty.getAll after the newer tab upgraded');
  const opensAfter = await page.evaluate(() => (window as any).__opens.length as number);
  expect(opensAfter, 'the next store call must open the database again, not reuse the closed connection').toBeGreaterThan(opensBefore);
  await context.close();
});

test('[09] an open that fails with an error rejects into memory, and a later call opens the database again', async ({ browser }) => {
  const context = await newContext(browser);
  // A database already at version 3 makes the app's open(…, 2) fail with a real VersionError.
  const prepare = await context.newPage();
  await prepare.goto(BLANK);
  await prepare.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('folio-offline', 3);
    request.onsuccess = () => { request.result.close(); resolve(); };

    request.onerror = () => reject(request.error);
  }));
  const page = await harness(context);
  const record = note('page-09');
  expectSettled(await call(page, 'pages', 'put', record), 'pages.put on a database the app cannot open');
  const first = await call(page, 'pages', 'getAll');
  expectSettled(first, 'pages.getAll on a database the app cannot open');
  expect((first.value as Row[]).map(r => r.id), 'the write stays readable from memory').toContain('page-09');
  // The version 3 database goes away (the user clears site data), so the next open can succeed.
  await prepare.evaluate(() => new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase('folio-offline');
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  }));
  const later = note('page-09-later');
  expectSettled(await call(page, 'fresh-pages', 'put', later), 'a later store call');
  await expect.poll(() => databaseVersion(page), { message: 'a later call must open the database again', timeout: 5000 }).toBe(2);
  const reader = await context.newPage();
  await reader.goto(BLANK);
  const state = await readDatabase(reader);
  expect(state.ownedPages).toEqual([{ key: 'page-09-later', value: later }]);
  await context.close();
});
