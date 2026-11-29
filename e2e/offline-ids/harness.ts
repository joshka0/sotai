// Gate fixtures. Expected outcomes come from FAILURE-LIST.md. The client code was
// read only to find selectors, store names, and how to go offline.
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { captureSessionOwner, cookieWriteHeaders } from '../principal-fixture.ts';
import * as Y from 'yjs';
import { base, control, bootstrapEmail, password, settleMs } from './env.js';

export interface Actor {
  id: string;
  email: string;
  cookie: string;
}

export interface Wire {
  status: number;
  body: any;
}

export async function reset() {
  const r = await fetch(`${control}/reset`, { method: 'POST', signal: AbortSignal.timeout(90_000) });
  expect(r.status, `instance reset failed: ${(await r.text()).slice(0, 300)}`).toBe(200);
}

function cookieOf(headers: Headers) {
  return headers
    .getSetCookie()
    .map((raw) => raw.split(';')[0])
    .join('; ');
}

export async function http(path: string, method = 'GET', body?: unknown, cookie = ''): Promise<Wire> {
  const headers: Record<string, string> = { Origin: base, Accept: 'application/json' };

  if (cookie) headers.Cookie = cookie;
  Object.assign(headers, cookieWriteHeaders(cookie, method));

  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const r = await fetch(new URL(path, base), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });

  const text = await r.text();
  let parsed: any = null;

  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }

  return { status: r.status, body: parsed };
}

function ok(r: Wire, what: string) {
  expect(r.status, `${what}: expected 2xx, got ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`).toBeGreaterThanOrEqual(200);
  expect(r.status, `${what}: expected 2xx, got ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`).toBeLessThan(300);

  return r.body;
}

/** The bootstrap address signs up once and becomes the instance admin (sign-in gate item 2). */
export async function admin(): Promise<Actor> {
  const r = await fetch(`${base}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: bootstrapEmail, password, name: 'Offline Admin' }),
  });

  expect(r.status, 'bootstrap sign-up').toBe(200);
  const cookie = cookieOf(r.headers);
  const users = ok(await http('/api/users', 'GET', undefined, cookie), 'list users').users as any[];
  const id = users.find((u) => u.email === bootstrapEmail).id;
  captureSessionOwner(cookie, id);

  return { id, email: bootstrapEmail, cookie };
}

/** The admin creates the space (rule 30) and becomes its manager. */
export async function space(a: Actor) {
  const created = ok(await http('/api/spaces', 'POST', { name: 'Offline Gate' }, a.cookie), 'create space');

  return String(created.id ?? created.slug);
}

/** An invited second user with the given role on the space. */
export async function member(a: Actor, spaceId: string, role: 'viewer' | 'editor', email = 'second@example.com'): Promise<Actor> {
  const invite = ok(
    await http('/api/invites', 'POST', { email, grants: [{ node: spaceId, role }], isAdmin: false, maxUses: 1 }, a.cookie),
    'create invitation',
  );

  const token = new URL(invite.url, base).pathname.split('/').at(-1)!;

  const r = await fetch(`${base}/api/invite/${token}/accept`, {
    method: 'POST',
    headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, name: 'Second User' }),
  });

  expect(r.status, 'accept invitation').toBeLessThan(300);
  const cookie = cookieOf(r.headers);
  const users = ok(await http('/api/users', 'GET', undefined, a.cookie), 'list users').users as any[];
  const id = users.find((u) => u.email === email).id;
  captureSessionOwner(cookie, id);

  return { id, email, cookie };
}

/** Kernel lookup of every page the actor can read under `within`. */
export async function pageIds(actor: Actor, within: string): Promise<string[]> {
  return ok(await http(`/api/nodes?type=page&within=${encodeURIComponent(within)}`, 'GET', undefined, actor.cookie), 'lookup pages').ids;
}

export async function pageText(actor: Actor, id: string): Promise<string> {
  const r = await http(`/api/pages/${encodeURIComponent(id)}`, 'GET', undefined, actor.cookie);

  return r.status === 200 ? `${r.body.title ?? ''}\n${r.body.markdown ?? ''}` : '';
}

/** Server pages in the space whose title or body holds `marker`. */
export async function serverPagesWith(actor: Actor, spaceId: string, marker: string): Promise<string[]> {
  const found: string[] = [];

  for (const id of await pageIds(actor, spaceId)) if ((await pageText(actor, id)).includes(marker)) found.push(id);

  return found;
}

/** Waits until exactly one server page holds `marker`, then checks it stays one. */
export async function oneServerPage(actor: Actor, spaceId: string, marker: string): Promise<string> {
  await expect.poll(() => serverPagesWith(actor, spaceId, marker), { timeout: settleMs, message: `one server page must hold ${marker}` }).toHaveLength(1);
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const pages = await serverPagesWith(actor, spaceId, marker);
  expect(pages, `a duplicate page with ${marker} appeared after the first one`).toHaveLength(1);

  return pages[0];
}

export async function waitForServerText(actor: Actor, id: string, marker: string) {
  await expect.poll(() => pageText(actor, id), { timeout: settleMs, message: `server page ${id} must hold ${marker}` }).toContain(marker);
}

export function count(text: string, marker: string) {
  return text.split(marker).length - 1;
}

// --- Browser -------------------------------------------------------------

export async function signedIn(context: BrowserContext, actor: Actor) {
  await context.addCookies(
    actor.cookie.split('; ').map((pair) => {
      const eq = pair.indexOf('=');

      return { name: pair.slice(0, eq), value: pair.slice(eq + 1), url: base };
    }),
  );
}

/** Persistence-failure switch (item 10): IndexedDB writes throw while the session flag is set. */
export async function installIndexedDbSwitch(context: BrowserContext) {
  await context.addInitScript(() => {
    const failing = () => {
      try {
        return sessionStorage.getItem('offline-gate-fail-idb') === '1';
      } catch {
        return false;
      }
    };

    const wrap = (proto: any, name: string) => {
      const original = proto[name];
      proto[name] = function (...args: unknown[]) {
        if (failing()) throw new DOMException('offline gate: forced IndexedDB failure', 'QuotaExceededError');

        return original.apply(this, args);
      };
    };

    // Reads and opens still work: the failure must hit the swap's writes, not the read before the create.
    for (const name of ['put', 'add', 'delete', 'clear']) wrap(IDBObjectStore.prototype, name);
    wrap(IDBFactory.prototype, 'deleteDatabase');
  });
}

export async function failIndexedDb(page: Page, on: boolean) {
  await page.evaluate((value) => sessionStorage.setItem('offline-gate-fail-idb', value), on ? '1' : '0');
}

export function marker(label: string) {
  return `GATE${label.toUpperCase()}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

const ULID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

export function pageIdFromUrl(url: string) {
  return /\/p\/([^/?#]+)/.exec(new URL(url).pathname)?.[1] ?? '';
}

export const editor = (page: Page) => page.locator('.cm-content').first();

/** The page content as a reader sees it, in any editor mode. */
export const content = (page: Page) => page.getByRole('main');

/** A page opens in Reading mode; Source mode edits the raw text. */
export async function sourceMode(page: Page) {
  await page.getByRole('radiogroup', { name: 'Editor mode' }).getByRole('radio', { name: 'Source' }).click();
  await expect(editor(page)).toBeVisible({ timeout: 15_000 });
}

export async function typeAtEnd(page: Page, text: string) {
  await expect(editor(page), 'the source editor must be open to type into').toBeVisible({ timeout: 15_000 });
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(text, { delay: 5 });
}

/** Opens the space while online so its tree is cached, then cuts the network. */
export async function openSpaceThenGoOffline(page: Page, spaceId: string) {
  await page.goto(`/s/${spaceId}`);
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible({ timeout: 30_000 });
  // The client creates offline into its cached tree; let the tree query finish first.
  await page.waitForLoadState('networkidle');
  await page.context().setOffline(true);
}

/** Creates a doc at the space root while offline and returns its device id. */
export async function createOfflineRoot(page: Page, spaceId: string, body: string) {
  await page.getByRole('button', { name: 'New page at the space root' }).click();
  await page.getByRole('menuitem', { name: 'New page' }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${spaceId}/p/[0-9A-Z]{26}`), { timeout: 15_000 });
  const deviceId = pageIdFromUrl(page.url());
  expect(deviceId, 'offline page must get a device ULID').toMatch(ULID);
  await sourceMode(page);
  await typeAtEnd(page, `\n\n${body}`);
  await expect(editor(page)).toContainText(body);
  await page.waitForTimeout(1000); // y-indexeddb writes asynchronously

  return deviceId;
}

/** Creates a child doc under the row `parentId` while offline and returns its device id. */
export async function createOfflineChild(page: Page, spaceId: string, parentId: string, body: string) {
  const row = page.locator(`[data-tree-page-id="${parentId}"]`);
  await row.hover();
  await row.getByRole('button', { name: 'Add a page' }).click();
  await page.getByRole('menuitem', { name: 'New page' }).click();
  await expect(page).not.toHaveURL(new RegExp(`/p/${parentId}$`), { timeout: 15_000 });
  await expect(page).toHaveURL(new RegExp(`/s/${spaceId}/p/[0-9A-Z]{26}`));
  const deviceId = pageIdFromUrl(page.url());
  expect(deviceId).toMatch(ULID);
  await sourceMode(page);
  await typeAtEnd(page, `\n\n${body}`);
  await expect(editor(page)).toContainText(body);
  await page.waitForTimeout(1000);

  return deviceId;
}

export async function goOnline(page: Page) {
  await page.context().setOffline(false);
}

export interface ClientStores {
  databases: string[];
  pages: any[];
  dirty: any[];
}

/** Reads the client's offline bookkeeping without creating any database. */
export async function clientStores(page: Page, ownerId: string): Promise<ClientStores> {
  return page.evaluate(async (ownerId) => {
    const databases = (await indexedDB.databases()).map((d) => d.name ?? '');

    const read = async (store: string) => {
      if (!databases.includes('folio-offline')) return [];

      return new Promise<any[]>((resolve, reject) => {
        const open = indexedDB.open('folio-offline');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;

          if (!db.objectStoreNames.contains(store)) {
            db.close();
            resolve([]);

            return;
          }

          const request = db.transaction(store, 'readonly').objectStore(store).getAll();
          request.onsuccess = () => {
            db.close();
            resolve(request.result.filter((row: { value: { ownerId?: string } }) => row.value.ownerId === ownerId).map((row: { value: unknown }) => row.value));
          };

          request.onerror = () => {
            db.close();
            reject(request.error);
          };
        };
      });
    };

    return { databases, pages: await read('owned-pages'), dirty: await read('owned-dirty') };
  }, ownerId);
}

/** The text of every shared type in one y-indexeddb room, or null when the room does not exist. */
export async function roomText(page: Page, room: string): Promise<string | null> {
  const updates = await page.evaluate(async (name) => {
    if (!(await indexedDB.databases()).some((d) => d.name === name)) return null;

    return new Promise<number[][]>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;

        if (!db.objectStoreNames.contains('updates')) {
          db.close();
          resolve([]);

          return;
        }

        const request = db.transaction('updates', 'readonly').objectStore('updates').getAll();
        request.onsuccess = () => {
          db.close();
          resolve(request.result.map((u: Uint8Array) => Array.from(u)));
        };

        request.onerror = () => {
          db.close();
          reject(request.error);
        };
      };
    });
  }, room);

  if (updates === null) return null;
  const doc = new Y.Doc();

  for (const update of updates) Y.applyUpdate(doc, Uint8Array.from(update));

  return [...doc.share.keys()]
    .map((key) => {
      try {
        return doc.getText(key).toString();
      } catch {
        return '';
      }
    })
    .join('\n');
}

export function mentions(value: unknown, id: string) {
  return JSON.stringify(value).includes(id);
}
