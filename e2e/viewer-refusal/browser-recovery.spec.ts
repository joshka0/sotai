// Browser cases of FAILURE-LIST.md: the built web client, the real server and the
// real collab socket, with Chromium IndexedDB. Titles start with the case id.
// Expectations come from ADR 0034: after a refusal the work stays on the device,
// is listed as unsynced, shows the read-only reason, and only a fresh connection
// with an accepted checkpoint removes it.
// Owners and recovery: VF-44, VF-45, VF-50 to VF-52.
import { test, expect } from '@playwright/test';
import { c, member } from './wire.ts';
import * as b from './browser.ts';
import { base } from './env.ts';
import { world, leave, setupWorlds, refusedThenPromoted } from './browserKit.ts';

setupWorlds();

test("[VF-44] a second owner on the same browser never loads, sends, erases or sees the first owner's refused work", async ({ browser }) => {
  const w = await world(browser);
  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(6_000);
  await leave(w);
  const other = await member(w.admin, w.spaceId, 'viewer', 'other-owner');
  await w.context.clearCookies();
  await w.context.addCookies(
    other.cookie.split('; ').map((pair) => {
      const eq = pair.indexOf('=');

      return { name: pair.slice(0, eq), value: pair.slice(eq + 1), url: base };
    }),
  );
  await w.page.goto(w.url);
  await w.page.waitForTimeout(8_000);
  const during = await b.stores(w.page);
  expect(
    during.dirty.filter((r) => r.ownerId === w.user.id),
    "the first owner's unsynced entry must stay",
  ).toHaveLength(1);
  expect(
    during.dirty.filter((r) => r.ownerId === other.id),
    "the second owner must not get an entry for the first owner's page",
  ).toHaveLength(0);
  expect(await b.noticeShown(w.page), "the first owner's refusal reason is shown to another owner").toBe(false);
  expect(await w.page.locator('body').innerText(), "the first owner's edit appears for another owner").toContain('before Friday');
  expect(await b.serverMarkdown(w)).toContain('before Friday');
  await w.context.clearCookies();
  await w.context.addCookies(
    w.user.cookie.split('; ').map((pair) => {
      const eq = pair.indexOf('=');

      return { name: pair.slice(0, eq), value: pair.slice(eq + 1), url: base };
    }),
  );
  await w.page.goto(`/s/${w.spaceId}`);
  await w.page.waitForTimeout(5_000);
  await b.expectRetained(w, local, 'after the first owner returns');
  await b.expectNoticeAnywhere(w.page, 'the first owner must see the refusal reason again');
});

test('[VF-45] unowned metadata and legacy Yjs databases stay unopened and undeleted by a refusal', async ({ browser }) => {
  const w = await world(browser);
  await w.page.goto('/api/health'); // a page of this origin that runs no app code

  const legacy = await w.page.evaluate(
    () =>
      new Promise<{ dirty: unknown; db: string }>((resolve, reject) => {
        const row = { id: 'legacy-dirty-01', note: 'Unsynced edit from the previous release' };
        const open = indexedDB.open('sotai-offline', 1);
        open.onupgradeneeded = () => {
          const db = open.result;
          db.createObjectStore('pages', { keyPath: 'id' });
          db.createObjectStore('dirty', { keyPath: 'id' }).put(row);
        };

        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          open.result.close();
          const y = indexedDB.open('sotai-y-legacy-page-01', 1);
          y.onupgradeneeded = () => {
            y.result.createObjectStore('updates', { autoIncrement: true }).put(new Uint8Array([0, 0]));
          };

          y.onerror = () => reject(y.error);
          y.onsuccess = () => {
            y.result.close();
            resolve({ dirty: row, db: 'sotai-y-legacy-page-01' });
          };
        };
      }),
  );

  const local = await b.demotedEditorReconnects(w, 'deletion');
  await w.page.waitForTimeout(8_000);
  await leave(w);
  const s = await b.stores(w.page);
  expect(s.legacyDirty, 'the unowned legacy record must stay unchanged').toEqual([legacy.dirty]);
  expect(s.databases, 'the legacy Yjs database must not be deleted').toContain(legacy.db);

  const updates = await w.page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('sotai-y-legacy-page-01');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const r = open.result.transaction('updates').objectStore('updates').count();
          r.onsuccess = () => {
            open.result.close();
            resolve(r.result);
          };
        };
      }),
  );

  expect(updates, 'the legacy Yjs database must keep its single record').toBe(1);
  await b.expectRefusalFrame(w, 'control: the refusal flow itself must have run');
  await b.expectRetained(w, local, 'owned work next to the legacy records');
});

test('[VF-50] recovery cleans only after a fresh connection resends the diff and the checkpoint is accepted', async ({ browser }) => {
  const w = await world(browser);
  await refusedThenPromoted(w, 'deletion');
  await b.spaNavigate(w.page, w.url);
  const deleted = (text: string) => !text.includes('before Friday');
  let sawEmptyDirty = false;
  await expect
    .poll(
      async () => {
        const empty = b.dirtyFor(await b.stores(w.page), w.pageId).length === 0;

        if (empty) {
          sawEmptyDirty = true;
          expect(deleted(await b.serverMarkdown(w)), 'the dirty entry was removed before the server held the deletion').toBe(true);
        }

        return empty;
      },
      { timeout: 45_000, intervals: [200], message: 'a fresh connection must recover the retained work' },
    )
    .toBe(true);
  expect(sawEmptyDirty).toBe(true);
  await leave(w);
  expect(await b.retainedText(w.page, w.pageId, w.user.id), 'the local recovery copy must be removed after confirmation').toBeNull();
  expect(await b.noticeAnywhere(w.page), 'the read-only reason must be cleared after recovery').toBe(false);
});

test('[VF-51] a recovered replacement appears exactly once in the browser and on the server after reloads', async ({ browser }) => {
  const w = await world(browser);
  await refusedThenPromoted(w, 'replacement');
  await b.spaNavigate(w.page, w.url);
  await expect.poll(() => b.serverMarkdown(w), { timeout: 45_000, message: 'the replacement must reach the server' }).toContain(b.EDIT_MARK);
  await w.page.waitForTimeout(3_000);

  for (let round = 0; round < 2; round++) {
    await w.page.reload();
    await expect(w.page.getByRole('main')).toContainText(b.EDIT_MARK, { timeout: b.WAIT });
    await w.page.waitForTimeout(3_000);
    const server = await b.serverMarkdown(w);
    expect(server.split(b.EDIT_MARK).length - 1, `server holds the replacement exactly once (reload ${round + 1})`).toBe(1);
    expect(server, 'the deleted text must not return').not.toContain('before Friday');
    const shown = await w.page.getByRole('main').innerText();
    expect(shown.split(b.EDIT_MARK).length - 1, `browser shows the replacement exactly once (reload ${round + 1})`).toBe(1);
    expect(shown).not.toContain('before Friday');
  }
});

test('[VF-52] a refused page keeps its snapshot while another page saves normally', async ({ browser }) => {
  const w = await world(browser);
  const second = await c.page(w.admin.cookie, w.spaceId, 'Travel plan');
  c.ok(
    await c.http(
      `/api/pages/${second}`,
      'PUT',
      { markdown: '# Travel plan\n\nQuarterly budget review.\n\nFinance needs the revised travel numbers before Friday.\n' },
      { cookie: w.admin.cookie },
    ),
    'write second page',
  );
  const tabB = await w.context.newPage();
  const framesB = b.recordFrames(tabB);
  await b.openSource(w.page, w.url);
  await b.openSource(tabB, `/s/${w.spaceId}/p/${second}`);
  await w.context.setOffline(true);

  for (const tab of [w.page, tabB]) await tab.evaluate(() => (window as any).__vfDrop());
  await b.applyEdit(w.page, 'deletion');
  await b.applyEdit(tabB, 'insertion');
  const localA = await b.retainedText(w.page, w.pageId, w.user.id);
  expect(localA).not.toBeNull();
  // Page A becomes view-only for this user; page B stays editable.
  c.ok(await c.http(`/api/nodes/${w.pageId}/restriction`, 'PUT', undefined, { cookie: w.admin.cookie }), 'restrict page A');
  await c.grant(w.admin.cookie, w.pageId, `user/${w.user.id}`, 'viewer');
  await w.context.setOffline(false);
  await expect.poll(async () => c.readMarkdown(w.admin.cookie, second), { timeout: 45_000, message: 'page B must save normally' }).toContain(b.EDIT_MARK);
  await b.expectRefusalFrame(w, 'page A must be refused');
  await w.page.waitForTimeout(6_000);
  await b.spaNavigate(w.page, `/s/${w.spaceId}`);
  await b.spaNavigate(tabB, `/s/${w.spaceId}`);
  await w.page.waitForTimeout(5_000);
  const s = await b.stores(w.page);
  expect(b.dirtyFor(s, w.pageId), 'page A stays unsynced').toHaveLength(1);
  expect(await b.retainedText(w.page, w.pageId, w.user.id), 'page A keeps its snapshot').toBe(localA);
  expect(b.dirtyFor(s, second), 'page B is confirmed and leaves the unsynced list').toHaveLength(0);
  expect(await c.readMarkdown(w.admin.cookie, w.pageId)).toContain('before Friday');
  expect(framesB.some(b.isRefusal), 'page B was refused too').toBe(false);
});
