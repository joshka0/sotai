// Browser helpers of the viewer-refusal cases. Selectors and store names were read
// from web/src only to find them; every expectation comes from ADR 0034.
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import * as Y from 'yjs';
import { adminUser, c, member, TEXT } from './wire.ts';
import { base } from './env.ts';

export const MESSAGE = 'Changes not saved because you can only view this page. Your work is kept on this device.';

export const REASON = /can only view this page/i;

export const KEPT = /work is kept on this device/i;

export const WAIT = 30_000;

export interface Who {
  id: string;
  email: string;
  cookie: string;
}

export interface World {
  admin: Who;
  spaceId: string;
  pageId: string;
  user: Who;
  context: BrowserContext;
  page: Page;
  frames: number[][];
  url: string;
}

/** Wraps WebSocket so a case can cut every open socket; new ones fail while the context is offline. */
const SOCKET_SWITCH = () => {
  const Real = window.WebSocket;
  const open = new Set<WebSocket>();
  (window as any).__vfSockets = open;
  (window as any).__vfDrop = () => {
    for (const ws of [...open]) ws.close();
  };

  window.WebSocket = class extends Real {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      open.add(this);
      this.addEventListener('close', () => open.delete(this));
    }
  } as typeof WebSocket;
};

/** Storage failure (IndexedDB writes throw while the session flag is set), as in e2e/offline-ids. */
const IDB_SWITCH = () => {
  const failing = () => {
    try {
      return sessionStorage.getItem('vf-fail-idb') === '1';
    } catch {
      return false;
    }
  };

  const wrap = (proto: any, name: string) => {
    const original = proto[name];
    proto[name] = function (...args: unknown[]) {
      if (failing()) throw new DOMException('viewer-refusal gate: forced IndexedDB failure', 'QuotaExceededError');

      return original.apply(this, args);
    };
  };

  for (const name of ['put', 'add', 'delete', 'clear']) wrap(IDBObjectStore.prototype, name);
};

export async function attach(context: BrowserContext, who: Who, opts: { idbSwitch?: boolean; locale?: string } = {}) {
  await context.addInitScript(SOCKET_SWITCH);

  if (opts.idbSwitch) await context.addInitScript(IDB_SWITCH);
  await context.addCookies(
    who.cookie.split('; ').map((pair) => {
      const eq = pair.indexOf('=');

      return { name: pair.slice(0, eq), value: pair.slice(eq + 1), url: base };
    }),
  );
}

/** Records every binary frame the page's sockets receive. */
export function recordFrames(page: Page): number[][] {
  const frames: number[][] = [];
  page.on('websocket', (ws) =>
    ws.on('framereceived', (f) => {
      if (typeof f.payload !== 'string') frames.push([...f.payload]);
    }),
  );

  return frames;
}

export const isRefusal = (f: number[]) => f.length === 4 && f[0] === 4 && f[1] === 2 && f[2] === 0 && f[3] === 0;

export async function newWorld(browser: Browser, opts: { role?: string; idbSwitch?: boolean; locale?: string } = {}): Promise<World> {
  const admin = await adminUser();
  const spaceId = await c.space(admin.cookie, 'Refusal browser');
  const pageId = await c.page(admin.cookie, spaceId, 'Budget review');
  c.ok(await c.http(`/api/pages/${pageId}`, 'PUT', { markdown: TEXT }, { cookie: admin.cookie }), 'write page text');
  const user = await member(admin, spaceId, opts.role ?? 'editor', 'writer');
  const context = await browser.newContext({ locale: opts.locale });
  await attach(context, user, opts);
  const page = await context.newPage();
  const frames = recordFrames(page);

  return { admin, spaceId, pageId, user, context, page, frames, url: `/s/${spaceId}/p/${pageId}` };
}

export async function demote(w: World, role = 'viewer') {
  await c.grant(w.admin.cookie, w.spaceId, `user/${w.user.id}`, role);
}

// --- editor ----------------------------------------------------------------

export const editor = (page: Page) => page.locator('.cm-content').first();

export async function openSource(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole('radiogroup', { name: 'Editor mode' }).getByRole('radio', { name: 'Source' }).click();
  await expect(editor(page)).toBeVisible({ timeout: WAIT });
  await expect(editor(page)).toContainText('Finance needs the revised travel numbers', { timeout: WAIT });
  await expect(page.locator('.sotai-editor__status[data-status="connected"]')).toBeVisible({ timeout: WAIT });
}

export type Edit = 'deletion' | 'insertion' | 'replacement' | 'delete-all';

export const EDIT_MARK = 'LOCALEDITMARK';

/** What the server text becomes if the edit is accepted, and what the local copy must read. */
export async function applyEdit(page: Page, kind: Edit) {
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');

  if (kind === 'insertion') await page.keyboard.type(`\n${EDIT_MARK} inserted line\n`, { delay: 5 });

  if (kind === 'deletion') {
    for (let i = 0; i < 'before Friday.\n'.length; i++) await page.keyboard.press('Backspace');
  }

  if (kind === 'replacement') {
    for (let i = 0; i < 'before Friday.\n'.length; i++) await page.keyboard.press('Backspace');
    await page.keyboard.type(`${EDIT_MARK} replacement`, { delay: 5 });
  }

  if (kind === 'delete-all') {
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
  }

  await page.waitForTimeout(1_200); // y-indexeddb writes asynchronously
}

export const localExpected = (kind: Edit) =>
  ({
    deletion: (t: string) => !t.includes('before Friday') && t.includes('Quarterly'),
    insertion: (t: string) => t.includes(`${EDIT_MARK} inserted line`) && t.includes('before Friday'),
    replacement: (t: string) => !t.includes('before Friday') && t.includes(`${EDIT_MARK} replacement`),
    'delete-all': (t: string) => !t.includes('Quarterly') && !t.includes('Finance'),
  })[kind];

/**
 * Setup only: the page loads some code lazily (the local graph's canvas, the editor modes). A tab
 * that goes offline before those chunks arrive shows the chunk-error screen, which is a separate
 * known bug. The cases here test refusal, so they let the initial chunks arrive first. The error
 * screen is not caught or hidden anywhere: a chunk that still fails later fails the case.
 */
export async function waitForLazyAssets(page: Page) {
  await expect(page.locator('section[aria-label="Local graph"] canvas'), 'harness: the local graph chunk must load before going offline').toBeVisible({
    timeout: WAIT,
  });
  await page.waitForLoadState('networkidle');
}

export async function goOffline(w: World) {
  await waitForLazyAssets(w.page);
  await w.context.setOffline(true);
  await w.page.evaluate(() => (window as any).__vfDrop());
  await expect(w.page.locator('.sotai-editor__status[data-status="offline"]')).toBeVisible({ timeout: WAIT });
}

export async function goOnline(w: World) {
  await w.context.setOffline(false);
}

/** Moves the SPA to another route without a reload or a request. */
export async function spaNavigate(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState(history.state, '', p);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

// --- stores -----------------------------------------------------------------

export interface Stores {
  dirty: any[];
  pages: any[];
  legacyDirty: any[];
  legacyPages: any[];
  rooms: string[];
  databases: string[];
}

/** Reads the offline bookkeeping without creating or upgrading any database. */
export async function stores(page: Page): Promise<Stores> {
  return page.evaluate(async () => {
    const databases = (await indexedDB.databases()).map((d) => d.name ?? '');

    const read = (store: string) =>
      new Promise<any[]>((resolve, reject) => {
        if (!databases.includes('sotai-offline')) return resolve([]);
        const open = indexedDB.open('sotai-offline');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;

          if (!db.objectStoreNames.contains(store)) {
            db.close();

            return resolve([]);
          }

          const req = db.transaction(store, 'readonly').objectStore(store).getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result);
          };

          req.onerror = () => {
            db.close();
            reject(req.error);
          };
        };
      });

    const owned = async (store: string) => (await read(store)).map((r) => r.value);

    return {
      dirty: await owned('owned-dirty'),
      pages: await owned('owned-pages'),
      legacyDirty: await read('dirty'),
      legacyPages: await read('pages'),
      rooms: databases.filter((n) => n.startsWith('sotai-y2:')),
      databases,
    };
  });
}

export const dirtyFor = (s: Stores, pageId: string) => s.dirty.filter((r) => r.pageId === pageId);

/** The text of one stored Yjs room, from its `updates` store. */
async function roomContent(page: Page, name: string): Promise<string> {
  const updates = await page.evaluate(
    async (room) =>
      new Promise<number[][]>((resolve, reject) => {
        const open = indexedDB.open(room);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;

          if (!db.objectStoreNames.contains('updates')) {
            db.close();

            return resolve([]);
          }

          const req = db.transaction('updates', 'readonly').objectStore('updates').getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result.map((u: Uint8Array) => Array.from(u)));
          };

          req.onerror = () => {
            db.close();
            reject(req.error);
          };
        };
      }),
    name,
  );

  const doc = new Y.Doc();

  for (const u of updates) Y.applyUpdate(doc, Uint8Array.from(u));

  return doc.getText('content').toString();
}

/** The text of the retained Yjs copy of one page for one owner, or null when that owner has none. Room name: `sotai-y2:` + `[ownerId, pageId]`. */
export async function retainedText(page: Page, pageId: string, ownerId: string): Promise<string | null> {
  const name = `sotai-y2:${JSON.stringify([ownerId, pageId])}`;

  return (await stores(page)).rooms.includes(name) ? roomContent(page, name) : null;
}

/** Every stored room, by name. */
export async function allRoomTexts(page: Page): Promise<Record<string, string>> {
  const out: Record<string, string> = {};

  for (const name of (await stores(page)).rooms) out[name] = await roomContent(page, name);

  return out;
}

/** A page made offline in the space root: returns its device id. Mirrors e2e/offline-ids. */
export async function createOfflineRoot(w: World, body: string): Promise<string> {
  const { page, spaceId } = w;
  await page.goto(`/s/${spaceId}`);
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible({ timeout: WAIT });
  await page.waitForLoadState('networkidle');
  // Setup only (see waitForLazyAssets): open an existing page in Source mode so the editor and graph chunks are loaded, then come back.
  await spaNavigate(page, w.url);
  await page.getByRole('radiogroup', { name: 'Editor mode' }).getByRole('radio', { name: 'Source' }).click();
  await expect(editor(page)).toBeVisible({ timeout: WAIT });
  await waitForLazyAssets(page);
  await spaNavigate(page, `/s/${spaceId}`);
  await expect(page.getByRole('navigation', { name: 'Page tree' })).toBeVisible({ timeout: WAIT });
  await page.waitForLoadState('networkidle');
  await w.context.setOffline(true);
  await page.getByRole('button', { name: 'New page at the space root' }).click();
  await page.getByRole('menuitem', { name: 'New page' }).click();
  await expect(page).toHaveURL(new RegExp(`/s/${spaceId}/p/[0-9A-Z]{26}`), { timeout: 15_000 });
  const deviceId = /\/p\/([^/?#]+)/.exec(new URL(page.url()).pathname)![1];
  await page.getByRole('radiogroup', { name: 'Editor mode' }).getByRole('radio', { name: 'Source' }).click();
  await expect(editor(page)).toBeVisible({ timeout: WAIT });
  await editor(page).click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(`\n\n${body}`, { delay: 5 });
  await expect(editor(page)).toContainText(body);
  await page.waitForTimeout(1_200);

  return deviceId;
}

// --- notices ----------------------------------------------------------------

/** The read-only notice, in the visible page or in the status chip's accessible name. */
export async function noticeShown(page: Page, pattern = REASON): Promise<boolean> {
  const visible = page.getByText(pattern).filter({ visible: true });

  if ((await visible.count()) > 0) return true;

  return await page
    .locator('[role="img"][aria-label], [role="status"], [role="alert"]')
    .evaluateAll(
      (els, source) => els.some((e) => new RegExp(source, 'i').test(`${e.getAttribute('aria-label') ?? ''} ${e.textContent ?? ''}`)),
      pattern.source,
    );
}

export async function expectNotice(page: Page, label: string, pattern = REASON) {
  await expect.poll(() => noticeShown(page, pattern), { timeout: WAIT, message: label }).toBe(true);
}

export async function openPanel(page: Page) {
  const button = page.locator('[data-connectivity]');
  await expect(button, 'the offline indicator must be shown while work is retained').toBeVisible({ timeout: WAIT });
  await button.click();
  const panel = page.getByRole('dialog', { name: 'Waiting to sync' });
  await expect(panel).toBeVisible();

  return panel;
}

export async function serverMarkdown(w: World) {
  return c.readMarkdown(w.admin.cookie, w.pageId);
}

export async function expectRefusalFrame(w: World, label = 'the server must send the read-only refusal [4,2,0,0] to the browser') {
  await expect.poll(() => w.frames.some(isRefusal), { timeout: WAIT, message: label }).toBe(true);
}

/**
 * VF-01's setup, shared by most cases: an editor opens the page online, goes offline and
 * edits, an administrator demotes the editor to viewer, and the editor's browser reconnects.
 * Returns the text of the local copy that the offline edit produced.
 */
export async function demotedEditorReconnects(w: World, kind: Edit = 'deletion'): Promise<string> {
  await openSource(w.page, w.url);
  await goOffline(w);
  await applyEdit(w.page, kind);
  const local = await retainedText(w.page, w.pageId, w.user.id);
  expect(local, 'harness: the offline edit must be stored on this device').not.toBeNull();
  expect(localExpected(kind)(local!), `harness: the stored copy must hold the ${kind}`).toBe(true);
  await demote(w);
  await goOnline(w);

  return local!;
}

/** The notice in the page or, failing that, in the offline panel (opened when the indicator offers it). */
export async function noticeAnywhere(page: Page, pattern = REASON): Promise<boolean> {
  if (await noticeShown(page, pattern)) return true;
  const button = page.locator('[data-connectivity]');

  if ((await button.count()) === 0) return false;
  const panel = page.getByRole('dialog', { name: 'Waiting to sync' });

  if (!(await panel.isVisible())) await button.first().click();

  return pattern.test(await panel.innerText().catch(() => ''));
}

export async function expectNoticeAnywhere(page: Page, label: string, pattern = REASON) {
  await expect.poll(() => noticeAnywhere(page, pattern), { timeout: WAIT, message: label }).toBe(true);
}

/** The retained work of one page after a refusal: unsynced entry, stored copy equal to the local text. */
export async function expectRetained(w: World, local: string, label = 'after the refusal') {
  const s = await stores(w.page);
  expect(dirtyFor(s, w.pageId), `${label}: the page must stay in the unsynced list`).toHaveLength(1);
  expect(await retainedText(w.page, w.pageId, w.user.id), `${label}: the stored copy must equal the local work`).toBe(local);
}
