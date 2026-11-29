import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import path from 'node:path';
import * as Y from 'yjs';
import { ulid } from 'ulidx';
import { browserFixture } from './browser.steps.ts';

let f: Awaited<ReturnType<typeof browserFixture>>;

const contexts = new Set<BrowserContext>();

test.beforeAll(async () => {
  test.setTimeout(180_000);
  f = await browserFixture(path.resolve('artifacts/expected-principal-ownership-browser'));
});

test.afterEach(async () => {
  for (const context of contexts) await context.close();
  contexts.clear();
});

test.afterAll(async () => {
  await f?.stack.close();
});

function cookies(actor: typeof f.a) {
  return actor.cookie.split('; ').map((part) => {
    const i = part.indexOf('=');

    return { name: part.slice(0, i), value: part.slice(i + 1), url: f.stack.base };
  });
}

async function blank(browser: Browser) {
  const context = await browser.newContext({ locale: 'en-US' });
  contexts.add(context);
  await context.addCookies(cookies(f.b));
  await context.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await context.route('**/__principal_fixture', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Storage fixture</title>' }));
  const page = await context.newPage();
  await page.goto(`${f.stack.base}/__principal_fixture`);

  return { context, page };
}

async function legacy(page: Page, hold = false) {
  return page.evaluate(
    async ({ hold, owner }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('folio-offline', 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('pages', { keyPath: 'id' });
          request.result.createObjectStore('dirty', { keyPath: 'pageId' });
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      const row = {
        id: 'legacy-page',
        ownerId: owner,
        space: 'notes',
        kind: 'doc',
        title: 'Unowned private content',
        parentPath: '',
        path: 'legacy.md',
        state: 'pending',
        attempts: 0,
        createdAt: '2026-01-01',
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['pages', 'dirty'], 'readwrite');
        tx.objectStore('pages').put(row);
        tx.objectStore('dirty').put({ pageId: 'legacy-dirty', kind: 'doc', space: 'notes', since: '2026-01-01' });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });

      if (hold) Object.defineProperty(window, 'heldOfflineDB', { value: db });
      else db.close();

      return row;
    },
    { hold, owner: f.b.id },
  );
}

async function readRows(page: Page, store: string) {
  return page.evaluate(async (store) => {
    const held: unknown = Object.getOwnPropertyDescriptor(window, 'heldOfflineDB')?.value;

    const db =
      held instanceof IDBDatabase
        ? held
        : await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('folio-offline');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });

    try {
      return await new Promise<unknown[]>((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    } finally {
      if (db !== held) db.close();
    }
  }, store);
}

async function panel(page: Page) {
  const trigger = page.locator('button[data-connectivity]').first();
  await expect(trigger).toBeVisible();
  await trigger.click();
}

test('EP-47/48/49/50/59/60 B cannot load or send A durable work; returning A can sync it', async ({ browser }) => {
  const { context, page } = await blank(browser);
  const localId = ulid();
  const marker = `Retained owner A ${Date.now()}`;
  const doc = new Y.Doc();
  doc.getText('content').insert(0, marker);
  const update = [...Y.encodeStateAsUpdate(doc)];
  doc.destroy();

  const original = await page.evaluate(
    async ({ owner, localId, serverId, space, update, marker }) => {
      const open = (name: string, upgrade: (db: IDBDatabase) => void) =>
        new Promise<IDBDatabase>((resolve, reject) => {
          const r = indexedDB.open(name, name === 'folio-offline' ? 2 : 1);
          r.onupgradeneeded = () => upgrade(r.result);
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });

      const db = await open('folio-offline', (db) => {
        db.createObjectStore('owned-pages', { keyPath: 'key' });
        db.createObjectStore('owned-dirty', { keyPath: 'key' });
      });

      const row = {
        ownerId: owner,
        id: localId,
        space,
        kind: 'doc',
        title: 'Owner A queued page',
        parentPath: '',
        path: 'owner-a-queued.md',
        state: 'pending',
        attempts: 0,
        createdAt: '2026-01-01',
      };

      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['owned-pages', 'owned-dirty'], 'readwrite');
        tx.objectStore('owned-pages').put({ key: JSON.stringify([owner, localId]), value: row });
        tx.objectStore('owned-dirty').put({
          key: JSON.stringify([owner, serverId]),
          value: { ownerId: owner, pageId: serverId, space, kind: 'doc', since: '2026-01-01' },
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();

      const ydb = await open(`sotai-y2:${JSON.stringify([owner, serverId])}`, (db) => {
        db.createObjectStore('updates', { autoIncrement: true });
        db.createObjectStore('custom');
      });

      await new Promise<void>((resolve, reject) => {
        const tx = ydb.transaction('updates', 'readwrite');
        tx.objectStore('updates').add(new Uint8Array(update));
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      ydb.close();

      return { key: JSON.stringify([owner, localId]), value: row };
    },
    { owner: f.a.id, localId, serverId: f.documentId, space: f.space, update, marker },
  );

  const creates: string[] = [];
  context.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/pages') creates.push(request.headers()['x-sotai-expected-principal']);
  });
  await page.goto(`${f.stack.base}/s/${f.space}/p/${f.documentId}`);
  await page.getByRole('group', { name: 'Editor mode' }).getByRole('button', { name: 'Source', exact: true }).click();
  await expect(page.locator('.cm-content').first()).toBeVisible();
  await expect(page.locator('.cm-content').first()).not.toContainText(marker);
  await panel(page);
  await expect(page.getByText(/Offline work from another account/)).toBeVisible();
  await expect(page.getByText('Owner A queued page', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Retry|Discard|Sync now/ })).toHaveCount(0);
  expect(creates).toEqual([]);
  expect(await readRows(page, 'owned-pages')).toEqual([original]);
  await context.addCookies(cookies(f.a));
  await page.reload();
  await expect.poll(async () => JSON.stringify(await f.a.json(`/api/spaces/${f.space}/tree`)), { timeout: 25_000 }).toContain('Owner A queued page');
  await expect.poll(async () => JSON.stringify(await f.a.json(`/api/pages/${f.documentId}`)), { timeout: 25_000 }).toContain(marker);
  expect(creates.length).toBeGreaterThan(0);
  expect(creates.every((value) => value === `user:${f.a.id}`)).toBe(true);
});

test('EP-52/53/54 additive upgrade keeps legacy rows unowned and never opens their Yjs database', async ({ browser }) => {
  const { context, page } = await blank(browser);
  const original = await legacy(page);
  await page.evaluate(async () => {
    const r = indexedDB.open('folio-y-legacy-page', 1);
    await new Promise<void>((resolve, reject) => {
      r.onupgradeneeded = () => r.result.createObjectStore('updates');
      r.onsuccess = () => {
        r.result.close();
        resolve();
      };

      r.onerror = () => reject(r.error);
    });
  });
  await context.addInitScript(() => {
    const calls: string[] = [];
    Object.defineProperty(window, 'principalStorageCalls', { value: calls });

    const open = IDBFactory.prototype.open,
      remove = IDBFactory.prototype.deleteDatabase;

    IDBFactory.prototype.open = function (name, version) {
      calls.push(`open:${name}`);

      return version === undefined ? open.call(this, name) : open.call(this, name, version);
    };

    IDBFactory.prototype.deleteDatabase = function (name) {
      calls.push(`delete:${name}`);

      return remove.call(this, name);
    };
  });
  await page.goto(`${f.stack.base}/s/${f.space}`);
  await panel(page);
  await expect(page.getByText(/Older offline work has no account owner/)).toBeVisible();
  await expect(page.getByText(/Older editor data/)).toBeVisible();
  await expect(page.getByText(original.title, { exact: true })).toHaveCount(0);
  expect(await readRows(page, 'pages')).toEqual([original]);
  const calls: string[] = await page.evaluate(() => Object.getOwnPropertyDescriptor(window, 'principalStorageCalls')?.value);
  expect(calls.filter((name) => /^(open|delete):folio-y-/.test(name))).toEqual([]);
});

for (const failure of ['blocked', 'aborted'])
  test(`EP-56 real IndexedDB ${failure} upgrade preserves v1 rows and reports unavailable`, async ({ browser }) => {
    const { context, page: holder } = await blank(browser);
    const original = await legacy(holder, failure === 'blocked');

    if (failure === 'aborted')
      await context.addInitScript(() => {
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (name, version) {
          const request = version === undefined ? open.call(this, name) : open.call(this, name, version);

          if (name === 'folio-offline' && version === 2) request.addEventListener('upgradeneeded', () => request.transaction?.abort());

          return request;
        };
      });
    const page = await context.newPage();
    await page.goto(`${f.stack.base}/s/${f.space}`);
    await panel(page);
    await expect(page.getByText(/Retained offline storage could not be checked/)).toBeVisible();
    expect(await readRows(holder, 'pages')).toEqual([original]);
    await expect(page.getByText(original.title, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Retry|Discard|Sync now/ })).toHaveCount(0);
  });

test('EP-61/63 sibling browser Origin cannot distinguish matching and mismatching principals', async ({ browser }) => {
  const { context, page } = await blank(browser);
  const sibling = new URL(f.stack.base);
  sibling.hostname = 'sibling.localhost';
  await context.route(`${sibling.origin}/**`, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Sibling fixture</title>' }));
  await page.goto(sibling.origin);

  for (const endpoint of ['/events', `/collab/${f.documentId}`]) {
    const outcomes = [];

    for (const userId of [f.a.id, f.b.id])
      outcomes.push(
        await page.evaluate(
          ({ base, endpoint, userId }) =>
            new Promise((resolve) => {
              const url = new URL(endpoint, base);
              url.protocol = 'ws:';
              url.searchParams.set('expectedPrincipal', `user:${userId}`);

              let opened = false,
                frames = 0,
                errors = 0;

              const socket = new WebSocket(url);

              const timeout = setTimeout(() => {
                socket.close();
                resolve({ timeout: true });
              }, 8000);

              socket.onopen = () => {
                opened = true;
              };

              socket.onmessage = () => {
                frames++;
              };

              socket.onerror = () => {
                errors++;
              };

              socket.onclose = (event) => {
                clearTimeout(timeout);
                resolve({ opened, frames, errors, code: event.code });
              };
            }),
          { base: f.stack.base, endpoint, userId },
        ),
      );
    expect(outcomes).toEqual([
      { opened: false, frames: 0, errors: 1, code: 1006 },
      { opened: false, frames: 0, errors: 1, code: 1006 },
    ]);
  }
});
