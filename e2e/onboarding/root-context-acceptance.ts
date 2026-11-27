import assert from 'node:assert/strict';
import { expect as expectPage } from '@playwright/test';
import { Gate } from './gate.ts';
import { Actor } from './api.ts';
import { followDocumentLink, observeProviders } from './root-observation.ts';

export function rootContextAcceptance(g: Gate, fixture: () => { space: string; pageId: string }) {
  const { browser } = g;
  g.test('A5', 'S3A1-08 cold startup renders while theme is held and removes analytics handoff before private work', async () => g.withPage(g.admin, async page => {
    let release: () => void = () => { throw new Error('theme request not registered'); };

    const held = new Promise<void>(resolve => { release = resolve; }); let themeReads = 0;
    let firstPrivateUrl: string | null = null;
    await page.route('**/api/theme', async route => { themeReads++; await held; await route.continue().catch(() => {}); });
    page.on('request', request => { if (new URL(request.url()).pathname === '/api/trash' && firstPrivateUrl === null) firstPrivateUrl = request.frame().url(); });

    try {
      await page.goto(browser.url('/trash?ph_did=11111111-1111-4111-8111-111111111111&ph_sid=22222222-2222-4222-8222-222222222222&keep=1#heading'));
      await expectPage(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();
      assert.equal(new URL(page.url()).search, '?keep=1'); assert.equal(new URL(page.url()).hash, '#heading');
      assert.equal(themeReads, 1); assert.ok(firstPrivateUrl); assert.equal(new URL(firstPrivateUrl).search, '?keep=1');
      await browser.shot(page, 'root-startup-theme-held');
    } finally { release(); }
  }));

  g.test('A5', 'S3A1-21/26/28/62 Settings preserves the editor and returns focus after Escape, Close and backdrop', async () => g.withPage(g.admin, async page => {
    const { space, pageId } = fixture(); await browser.goto(page, `/s/${space}/p/${pageId}`);
    await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');
    await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
    const editor = page.locator('.cm-editor').first(); await expectPage(editor).toBeVisible(); const original = await editor.elementHandle(); assert.ok(original);
    await page.getByRole('button', { name: 'User menu', exact: true }).click(); await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Personal settings', exact: true }); await expectPage(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Dark', exact: true }).click(); await dialog.getByRole('button', { name: 'Wide', exact: true }).click();
    await expectPage(page.locator('html')).toHaveAttribute('data-theme', 'dark'); await expectPage(page.locator('html')).toHaveAttribute('data-width', 'wide');
    assert.equal(await original.evaluate(element => element.isConnected && element === document.querySelector('.cm-editor')), true, 'settings recreated the active editor');
    await page.keyboard.press('Escape'); await expectPage(dialog).toHaveCount(0);
    await expectPage(page.getByRole('button', { name: 'User menu', exact: true })).toBeFocused();

    for (const close of ['button', 'backdrop']) {
      await page.getByRole('button', { name: 'User menu', exact: true }).click(); await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
      await dialog.getByRole('button', { name: 'Narrow', exact: true }).focus();

      if (close === 'button') await dialog.getByRole('button', { name: 'Close', exact: true }).click();
      else await page.mouse.click(2, 2);
      await expectPage(dialog).toHaveCount(0); await expectPage(page.getByRole('button', { name: 'User menu', exact: true })).toBeFocused();
      assert.equal(await original.evaluate(element => element.isConnected && element === document.querySelector('.cm-editor')), true, `${close} replaced the editor`);
    }

    await expectPage(editor).toContainText('Root acceptance body.'); await browser.shot(page, 'root-shared-settings-editor');
  }));

  g.test('A5', 'S3A1-62 session teardown closes Settings without focusing a detached User menu', async () => {
    const login = await g.http.signIn(g.admin.email); assert.equal(login.status, 200);
    const actor = new Actor(g.http, g.http.cookieOf(login.headers), g.admin.email, g.admin.id);
    await g.withPage(actor, async page => {
      await observeProviders(page);
      const { space, pageId } = fixture(); await browser.goto(page, `/s/${space}/p/${pageId}?signin=1`);
      const menu = page.getByRole('button', { name: 'User menu', exact: true }); await menu.click();
      await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
      const dialog = page.getByRole('dialog', { name: 'Personal settings', exact: true }); await expectPage(dialog).toBeVisible();
      const privateDialog = await dialog.elementHandle(); assert.ok(privateDialog);
      await expectPage.poll(() => page.evaluate(() => window.__foldkitAcceptance.authProviders)).toBe(1);
      // The open modal makes the page behind it inert, so a role query cannot see the trigger.
      const trigger = await page.locator('#sidebar-user-menu-trigger').elementHandle(); assert.ok(trigger);
      await trigger.evaluate(element => {
        const focus = element.focus.bind(element); element.dataset.detachedFocus = '0';
        element.focus = options => { if (!element.isConnected) element.dataset.detachedFocus = String(Number(element.dataset.detachedFocus) + 1); focus(options); };
      });
      const result = await page.request.post(browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } }); assert.equal(result.status(), 200);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await page.waitForURL(url => url.pathname === `/public/${space}/p/${pageId}`);
      const signIn = page.getByRole('link', { name: 'Sign in', exact: true }); await expectPage(signIn).toBeVisible();
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');
      await expectPage(menu).toHaveCount(0); await expectPage(page.getByRole('dialog')).toHaveCount(0);
      await expectPage(page.getByLabel('Name', { exact: true })).toHaveCount(0);
      await expectPage(page.getByRole('radio', { name: 'Live edit', exact: true })).toHaveCount(0);
      await expectPage.poll(() => page.evaluate(() => window.__foldkitAcceptance.authProviders)).toBe(0);
      assert.equal(await privateDialog.evaluate(element => element.isConnected), false);
      await signIn.focus(); await page.keyboard.press('Escape'); await expectPage(signIn).toBeFocused();
      assert.deepEqual(await trigger.evaluate(element => ({ connected: element.isConnected, detachedFocus: element.dataset.detachedFocus })), { connected: false, detachedFocus: '0' });
      await browser.shot(page, 'root-settings-session-teardown');
    });
  });

  g.test('A5', 'S3A1-29 lazy route failure stops bounded reload recovery and retains the retry UI', async () => g.withPage(g.admin, async page => {
    const { space } = fixture(); let documents = 0; let failures = 0;
    page.on('request', request => { if (request.resourceType() === 'document') documents++; });
    await page.route('**/assets/GraphPage-*.js', async route => { failures++; await route.fulfill({ status: 404, body: 'missing lazy chunk', contentType: 'text/plain' }); });
    await browser.goto(page, `/s/${space}`); await browser.onSpaceHome(page, space);
    await (await followDocumentLink(page, `/s/${space}/graph`)).click();
    await expectPage(page.getByRole('button', { name: 'Retry', exact: true })).toBeVisible({ timeout: 20_000 });
    assert.ok(failures > 0, 'the fixture did not withhold the actual lazy module');
    assert.ok(documents <= 3, 'chunk recovery reloaded repeatedly');
    await expectPage(page.getByRole('heading', { name: 'Application Crash' })).toHaveCount(0);
    await browser.shot(page, 'root-lazy-retry');
  }));
}
