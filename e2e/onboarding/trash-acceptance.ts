import assert from 'node:assert/strict';
import { expect as expectPage, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor, createSpace, tree, flatten } from './api.ts';
import { Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';
import { signInScreen, toast, fillSignIn, submitSignIn } from './sign-in.ts';

const itemSchema = z.object({ id: z.string(), pageId: z.string(), title: z.string(), origPath: z.string(), space: z.string(), kind: z.string(), deletedAt: z.string() }).passthrough();
const listSchema = z.object({ items: z.array(itemSchema), total: z.number(), spaces: z.array(z.string()) });
const restoredSchema = z.object({ pageId: z.string(), restoredPath: z.string(), space: z.string(), renamed: z.boolean() });

export function trashAcceptance(g: Gate) {
  const { browser, http, c } = g;
  let reader: Actor;
  let sequence = 0;
  let visual: Awaited<ReturnType<typeof deletedFixture>>;
  const route = (space: string) => `/trash?space=${encodeURIComponent(space)}`;
  const listed = async (space: string) => listSchema.parse(await g.admin.json(`/api/trash?space=${encodeURIComponent(space)}`));
  async function createPage(space: string, title: string, kind: 'doc' | 'board' = 'doc', fileStem?: string) {
    return z.object({ id: z.string() }).parse(await g.admin.json('/api/pages', 'POST', { parent: space, title, kind, ...(fileStem ? { fileStem } : {}) })).id;
  }
  async function deletedFixture(label: string, kind: 'doc' | 'board' = 'doc') {
    const space = await createSpace(g.admin, `Trash ${++sequence}`);
    const title = `Trash ${label} ${sequence}`;
    const pageId = await createPage(space, title, kind, kind === 'doc' ? 'work-plan' : undefined);
    await g.admin.json(`/api/nodes/${pageId}`, 'DELETE');
    const item = (await listed(space)).items.find(item => item.pageId === pageId);
    assert.ok(item, 'the fixture page must appear in the real trash');
    return { space, title, pageId, item };
  }
  async function open(page: Page, fixture: { space: string; title: string }) {
    await browser.goto(page, route(fixture.space));
    await expectPage(page.getByRole('row', { name: new RegExp(fixture.title) })).toBeVisible();
  }
  const row = (page: Page, title: string) => page.getByRole('row', { name: new RegExp(title) });
  const confirm = (page: Page) => page.getByRole('dialog', { name: 'Delete forever?', exact: true });
  async function signedSession() {
    const session = await http.signIn(g.admin.email); assert.equal(session.status, 200);
    return new Actor(http, http.cookieOf(session.headers), g.admin.email, g.admin.id);
  }

  g.phase('Foldkit trash acceptance', async () => {
    await g.fresh('foldkit-trash'); g.admin = await http.firstAdmin();
    reader = await http.accept(g.admin, 'trash.reader@example.com');
    visual = await deletedFixture('visual');
  });

  g.test('E3', 'TR-01/02 signed-out callers see sign-in; signed-in viewers see only the server scope', async () => {
    await g.withPage(null, async page => {
      await browser.goto(page, route(visual.space));
      await expectPage(signInScreen(page)).toBeVisible();
      await expectPage(page.getByText(visual.title, { exact: true })).toHaveCount(0);
      assert.equal(new URL(page.url()).pathname, '/trash');
    });
    const denied = listSchema.parse(await reader.json('/api/trash'));
    assert.equal(denied.total, 0);
    await g.withPage(reader, async page => {
      await browser.goto(page, '/trash'); await expectPage(page.getByTestId('empty-state')).toBeVisible();
      await expectPage(page.getByLabel('Keep deleted items (days)')).toHaveCount(0);
      await expectPage(page.getByText(visual.title, { exact: true })).toHaveCount(0);
    });
    assert.equal((await reader.raw('/api/trash/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"retentionDays":30}' })).status, 403);
    assert.equal((await reader.raw(`/api/trash/${visual.item.id}/restore`, { method: 'POST' })).status, 404);
    assert.equal((await listed(visual.space)).total, 1);
    save(c.folder, 'trash-viewer-scope.json', denied);
  });

  // Rule 105: an instance admin reads every page, so an admin does see a restricted page in trash. The person who must not
  // learn its title or path is a space viewer who is not an instance admin and has no read right on that page.
  g.test('E3', 'TR-02 a space viewer without read on a restricted page cannot learn its title or path from trash', async () => {
    const space = await createSpace(g.admin, `Private trash ${++sequence}`);
    const pageId = await createPage(space, 'Restricted source title', 'doc', 'restricted-source');
    await g.admin.json(`/api/nodes/${pageId}/restriction`, 'PUT');
    const other = await http.accept(g.admin, `trash.other.viewer.${sequence}@example.com`, [{ node: space, role: 'viewer' }]);
    await g.admin.json(`/api/nodes/${pageId}`, 'DELETE');
    assert.ok((await listed(space)).items.some(item => item.pageId === pageId), 'the historical reader must see its own deleted page');
    const result = listSchema.parse(await other.json('/api/trash'));
    assert.ok(!result.items.some(item => item.title === 'Restricted source title' || item.origPath.includes('restricted-source')));
    const hidden = (await listed(space)).items.find(item => item.pageId === pageId); assert.ok(hidden);
    assert.equal((await other.raw(`/api/trash/${hidden.id}/restore`, { method: 'POST' })).status, 404);
    await g.withPage(other, async page => {
      await browser.goto(page, route(space));
      await expectPage(page.getByText('Restricted source title', { exact: true })).toHaveCount(0);
      await expectPage(page.getByRole('cell', { name: /restricted-source/ })).toHaveCount(0);
      await browser.shot(page, 'trash-restricted-viewer');
    });
    save(c.folder, 'trash-restricted-scope.json', result);
  });

  g.test('E3', 'TR-07/08 space changes update the real URL, preserve other parameters and survive Back', async () => {
    const first = await deletedFixture('filter-first'); const second = await deletedFixture('filter-second');
    await g.withPage(g.admin, async page => {
      await browser.goto(page, `${route(first.space)}&keep=1`);
      const filter = page.getByLabel(/^Space/);
      await expectPage(filter).toHaveValue(first.space);
      await expectPage(filter.getByRole('option', { name: second.space, exact: true })).toHaveCount(1);
      await filter.selectOption(second.space);
      await page.waitForURL(url => url.pathname === '/trash' && url.searchParams.get('space') === second.space);
      assert.equal(new URL(page.url()).searchParams.get('keep'), '1');
      await expectPage(row(page, second.title)).toBeVisible(); await expectPage(row(page, first.title)).toHaveCount(0);
      await page.goBack(); await expectPage(filter).toHaveValue(first.space);
      await expectPage(row(page, first.title)).toBeVisible();
    });
  });

  g.test('E3', 'TR-14/15 restore uses the returned conflict path and refreshes the cached tree through the host', async () => {
    const f = await deletedFixture('conflict');
    await createPage(f.space, 'Replacement', 'doc', 'work-plan');
    await g.withPage(g.admin, async page => {
      await browser.goto(page, `/s/${f.space}`);
      await expectPage(page.getByRole('button', { name: f.title, exact: true })).toHaveCount(0);
      await page.getByRole('button', { name: 'User menu', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Trash', exact: true }).click();
      await expectPage(row(page, f.title)).toBeVisible();
      const response = page.waitForResponse(r => new URL(r.url()).pathname === `/api/trash/${f.item.id}/restore` && r.request().method() === 'POST');
      await row(page, f.title).getByRole('button', { name: 'Restore', exact: true }).click();
      const result = restoredSchema.parse(await (await response).json()); assert.equal(result.renamed, true);
      await expectPage(toast(page)).toContainText(`The path was taken — restored alongside as: ${result.restoredPath}`);
      const link = page.getByRole('link', { name: 'Open', exact: true });
      await expectPage(link).toHaveAttribute('href', `/s/${encodeURIComponent(result.space)}/p/${encodeURIComponent(result.pageId)}`);
      await browser.shot(page, 'trash-conflict-toast');
      await page.getByRole('link', { name: 'Back', exact: true }).click();
      await browser.onSpaceHome(page, f.space);
      const restored = page.locator('[data-sotai-sidebar]').getByRole('button', { name: f.title, exact: true });
      await expectPage(restored).toBeVisible();
      assert.ok(flatten(await tree(g.admin, f.space)).some(item => item.id === result.pageId));
      await restored.click(); await page.waitForURL(url => url.pathname === `/s/${result.space}/p/${result.pageId}`);
      await browser.goto(page, route(f.space)); await expectPage(page.getByTestId('empty-state')).toBeVisible();
      save(c.folder, 'trash-conflict-restore.json', result);
    });
  });

  g.test('E3', 'TR-14/15 restoring a space refreshes the space list and shows its destination', async () => {
    const space = await createSpace(g.admin, `Restore space ${++sequence}`);
    await g.admin.json(`/api/nodes/${space}`, 'DELETE');
    const item = (await listed(space)).items.find(item => item.kind === 'space'); assert.ok(item);
    await g.withPage(g.admin, async page => {
      await browser.goto(page, `/s/${visual.space}`);
      await page.getByRole('button', { name: 'User menu', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Trash', exact: true }).click();
      const response = page.waitForResponse(r => new URL(r.url()).pathname === `/api/trash/${item.id}/restore` && r.request().method() === 'POST');
      await row(page, item.title).getByRole('button', { name: 'Restore', exact: true }).click();
      const result = restoredSchema.parse(await (await response).json());
      await expectPage(toast(page)).toContainText(`Space restored: ${result.space}`);
      await expectPage(page.getByRole('link', { name: 'Open', exact: true })).toHaveAttribute('href', `/s/${encodeURIComponent(result.space)}`);
      const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/spaces');
      await page.getByRole('link', { name: 'Back', exact: true }).click();
      const spaces = z.object({ spaces: z.array(z.object({ slug: z.string() })) }).parse(await (await refreshed).json());
      assert.ok(spaces.spaces.some(item => item.slug === result.space)); save(c.folder, 'trash-restored-spaces.json', { result, ...spaces });
    });
  });

  for (const how of ['Cancel', 'Escape', 'backdrop'] as const) g.test('E3', `TR-17/18 ${how} dismisses permanent delete, restores focus and sends no DELETE`, async () => {
    const f = await deletedFixture(`dismiss-${how}`);
    await g.withPage(g.admin, async page => {
      const deletes: string[] = []; page.on('request', request => { if (request.method() === 'DELETE' && request.url().includes('/api/trash')) deletes.push(request.url()); });
      await open(page, f); const trigger = row(page, f.title).getByRole('button', { name: 'Delete forever', exact: true }); await trigger.click();
      await expectPage(confirm(page)).toContainText(`"${f.title}" will be deleted permanently`);
      await expectPage(confirm(page).getByRole('button', { name: 'Delete forever', exact: true })).toHaveClass(/button--danger/);
      assert.equal(await confirm(page).evaluate(dialog => dialog.contains(document.activeElement)), true);
      if (how === 'Cancel') await confirm(page).getByRole('button', { name: 'Cancel', exact: true }).click();
      else if (how === 'Escape') await page.keyboard.press('Escape');
      else await page.mouse.click(2, 2);
      await expectPage(confirm(page)).not.toBeVisible(); await expectPage(trigger).toBeFocused();
      assert.deepEqual(deletes, []); assert.ok((await listed(f.space)).items.some(item => item.id === f.item.id));
      await browser.shot(page, `trash-dismiss-${how}`);
    });
  });

  g.test('E3', 'TR-17/18/19 a pending purge disables duplicate confirmation and then refreshes trash', async () => {
    const f = await deletedFixture('purge');
    await g.withPage(g.admin, async page => {
      let release = () => {}; const held = new Promise<void>(resolve => { release = resolve; }); let writes = 0;
      await page.route(browser.url(`/api/trash/${f.item.id}`), async intercepted => {
        writes++; const response = await intercepted.fetch(); await held;
        await intercepted.fulfill({ response }).catch(() => undefined);
      });
      try {
        await open(page, f); await row(page, f.title).getByRole('button', { name: 'Delete forever', exact: true }).click();
        await confirm(page).getByRole('textbox').fill(f.title);
        await confirm(page).getByRole('button', { name: 'Delete forever', exact: true }).click();
        await expectPage(confirm(page).getByRole('button', { name: 'Please wait…', exact: true })).toBeDisabled();
        await expectPage(confirm(page).getByRole('button', { name: 'Cancel', exact: true })).toBeEnabled();
        await page.keyboard.press('Enter'); release(); await expectPage(page.getByTestId('empty-state')).toBeVisible();
        assert.equal(writes, 1); assert.equal((await listed(f.space)).total, 0);
      } finally { release(); }
    });
  });

  g.test('E3', 'TR-17/19 empty deletes only the confirmed space and shows the server count', async () => {
    const selected = await deletedFixture('empty-selected'); const other = await deletedFixture('empty-other');
    await g.withPage(g.admin, async page => {
      await open(page, selected); await page.getByRole('button', { name: 'Empty trash', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Empty the trash?', exact: true });
      await expectPage(dialog).toContainText(`Every trash item of the "${selected.space}" space`);
      const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/trash' && r.request().method() === 'DELETE');
      await dialog.getByRole('button', { name: 'Empty trash', exact: true }).click();
      const result = z.object({ removed: z.number() }).parse(await (await response).json());
      await expectPage(toast(page)).toContainText(`Trash emptied: ${result.removed}`);
      await expectPage(page.getByTestId('empty-state')).toBeVisible();
      assert.equal((await listed(selected.space)).total, 0); assert.equal((await listed(other.space)).total, 1);
      save(c.folder, 'trash-empty-space.json', result);
    });
  });

  g.test('E3', 'TR-21 losing the first empty response must not empty a newly deleted item on retry', async () => {
    const f = await deletedFixture('response-loss'); const concurrent = await createPage(f.space, 'Deleted after the first empty');
    await g.withPage(g.admin, async page => {
      let writes = 0;
      await page.route(url => url.pathname === '/api/trash' && url.searchParams.get('space') === f.space, async intercepted => {
        if (intercepted.request().method() !== 'DELETE') return intercepted.continue();
        writes++; const response = await intercepted.fetch(); assert.equal(response.status(), 200);
        if (writes === 1) {
          await g.admin.json(`/api/nodes/${concurrent}`, 'DELETE');
          await intercepted.fulfill({ status: 503, json: { error: 'response lost after commit' } });
        } else await intercepted.fulfill({ response });
      });
      await open(page, f); await page.getByRole('button', { name: 'Empty trash', exact: true }).click();
      await page.getByRole('dialog', { name: 'Empty the trash?' }).getByRole('button', { name: 'Empty trash', exact: true }).click();
      await expectPage(toast(page).filter({ hasText: /Trash emptied|temporarily unavailable|Failed to delete/ })).toBeVisible();
      const remaining = await listed(f.space); save(c.folder, 'trash-empty-response-loss.json', { writes, remaining });
      assert.ok(remaining.items.some(item => item.pageId === concurrent), 'a retry removed an item deleted after the confirmed operation committed');
      assert.equal(writes, 1, 'a lost empty response must not create an extra write');
    });
  });

  g.test('E3', 'TR-01 session expiry on focus refresh removes rows and keeps the trash route', async () => g.withPage(await signedSession(), async page => {
    await open(page, visual);
    assert.equal((await page.request.post(browser.url('/api/auth/sign-out'), { headers: { Origin: g.stack.base }, data: {} })).status(), 200);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expectPage(signInScreen(page)).toBeVisible();
    await expectPage(page.getByText(visual.title, { exact: true })).toHaveCount(0);
    assert.equal(new URL(page.url()).pathname, '/trash'); await browser.shot(page, 'trash-session-expired');
  }));

  g.test('E3', 'TR-01/04 a restore response after unmount and logout cannot enter the next user session', async () => {
    const f = await deletedFixture('late-restore');
    await g.withPage(await signedSession(), async page => {
      let release = () => {}; const held = new Promise<void>(resolve => { release = resolve; });
      let restored: z.infer<typeof restoredSchema> | undefined;
      await page.route(browser.url(`/api/trash/${f.item.id}/restore`), async intercepted => {
        const response = await intercepted.fetch(); restored = restoredSchema.parse(await response.json()); await held;
        await intercepted.fulfill({ response }).catch(() => undefined);
      });
      try {
        await open(page, f); await row(page, f.title).getByRole('button', { name: 'Restore', exact: true }).click();
        await expectPage(row(page, f.title).getByRole('button', { name: 'Restore', exact: true })).toBeDisabled();
        await expectPage.poll(() => restored?.pageId).toBeTruthy(); assert.ok(restored);
        assert.equal((await g.admin.raw(`/api/pages/${restored.pageId}`)).status, 200);
        await page.getByRole('link', { name: 'Back', exact: true }).click();
        await page.getByRole('button', { name: 'User menu', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
        await expectPage(signInScreen(page)).toBeVisible(); release();
        await fillSignIn(page, reader.email);
        const signedIn = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/state' && response.status() === 200);
        await submitSignIn(page); await signedIn;
        await page.goBack(); await expectPage(page.getByTestId('empty-state')).toBeVisible();
        assert.equal(new URL(page.url()).pathname, '/trash');
        await expectPage(toast(page).filter({ hasText: /Restored/ })).toHaveCount(0);
        await expectPage(page.getByRole('link', { name: 'Open', exact: true })).toHaveCount(0);
        await browser.shot(page, 'trash-after-user-change');
      } finally { release(); }
    });
  });

  g.screenChecks('Foldkit trash list', page => open(page, visual), () => g.admin);
  g.screenChecks('Foldkit trash confirmation', async page => {
    await open(page, visual); await row(page, visual.title).getByRole('button', { name: 'Delete forever', exact: true }).click();
    await expectPage(confirm(page)).toBeVisible();
  }, () => g.admin);
  g.test('X4', 'TR-11 phone table scrolls within its container without widening the page', () => g.withPage(g.admin, async page => {
    await open(page, visual);
    const layout = await page.getByRole('table').evaluate(table => ({
      tableScrolls: !!table.parentElement && table.parentElement.scrollWidth > table.parentElement.clientWidth,
      pageScrolls: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }));
    save(c.folder, 'trash-phone-table.json', layout); assert.deepEqual(layout, { tableScrolls: true, pageScrolls: false });
  }, 'light', 'phone'));
}
