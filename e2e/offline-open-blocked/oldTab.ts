// The "old tab" of the failure list: a second page of the same origin that
// runs the previous app version's database code. It opens `sotai-offline` at
// version 1, creates the legacy stores `pages` and `dirty`, and ignores
// `versionchange`, so it never lets an upgrade through.
import type { BrowserContext, Page } from '@playwright/test';

export interface LegacyRow { id: string; note: string }

export const legacyPage: LegacyRow = { id: 'legacy-page-01', note: 'Draft kept from the previous release' };

export const legacyDirty: LegacyRow = { id: 'legacy-dirty-01', note: 'Unsynced edit from the previous release' };

/** `url` must be a page of the origin under test that runs no app code. */
export async function openOldTab(context: BrowserContext, url: string): Promise<Page> {
  const tab = await context.newPage();
  await tab.goto(url);
  await tab.evaluate(([pageRow, dirtyRow]) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('sotai-offline', 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('pages', { keyPath: 'id' }).put(pageRow);
      db.createObjectStore('dirty', { keyPath: 'id' }).put(dirtyRow);
    };

    request.onsuccess = () => {
      request.result.onversionchange = () => { /* the old release never closes */ };

      resolve();
    };

    request.onerror = () => reject(request.error);
  }), [legacyPage, legacyDirty]);

  return tab;
}

/** Creates the version 1 database with its legacy records, then lets go of it. */
export async function seedLegacyDatabase(context: BrowserContext, url: string): Promise<void> {
  const tab = await openOldTab(context, url);
  await tab.close();
}

export interface DatabaseState { version: number | null; stores: string[]; pages: unknown[]; dirty: unknown[]; ownedPages: unknown[]; ownedDirty: unknown[] }

/** Reads `sotai-offline` as it stands, without a version, so it never upgrades. Rejects after 5 s if blocked. */
export async function readDatabase(tab: Page): Promise<DatabaseState> {
  return tab.evaluate(() => new Promise<DatabaseState>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('reading sotai-offline did not finish in 5 s')), 5000);
    const request = indexedDB.open('sotai-offline');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const stores = [...db.objectStoreNames];

      const all = (name: string) => stores.includes(name)
        ? new Promise<unknown[]>((ok, fail) => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error); })
        : Promise.resolve([]);

      Promise.all([all('pages'), all('dirty'), all('owned-pages'), all('owned-dirty')]).then(([pages, dirty, ownedPages, ownedDirty]) => {
        clearTimeout(timer);
        const version = db.version;
        db.close();
        resolve({ version, stores, pages, dirty, ownedPages, ownedDirty });
      }, reject);
    };
  }));
}
