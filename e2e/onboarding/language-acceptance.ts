import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { Gate } from './gate.ts';
import { openShell, type ShellFixture } from './shell-acceptance.ts';

const OWN_NAMES = ['English', 'Deutsch', 'Eesti', 'Español', 'Français', 'Italiano', 'Português', 'Svenska', 'Русский', '日本語', '中文'];

const trigger = (page: Page) => page.locator('#sidebar-user-menu-trigger');

/** Opens the user menu, then the item. The names are the ones of the language the shell shows now. */
async function chooseFromUserMenu(page: Page, menu: string, item: string) {
  await trigger(page).click(); await check(page.getByRole('menu', { name: menu, exact: true })).toBeVisible();
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

export function languageAcceptance(g: Gate, fixture: () => ShellFixture) {
  g.test('A5', 'SS-100/101/104 an admin picks Deutsch in Settings, the sidebar is German, and it stays German after a reload and on a new device; General opens from the user menu', async () => {
    const f = fixture();

    try {
      await g.withPage(g.admin, async page => {
        await openShell(g, page, f);
        await check(trigger(page)).toHaveAttribute('aria-label', 'User menu');
        await chooseFromUserMenu(page, 'User menu', 'Settings');
        const group = page.getByRole('dialog').getByRole('group', { name: 'Language', exact: true });
        await check(group.getByRole('button')).toHaveCount(OWN_NAMES.length);
        assert.equal((await group.getByRole('button').allTextContents())[0], 'English');
        assert.deepEqual([...(await group.getByRole('button').allTextContents())].sort(), [...OWN_NAMES].sort());
        const saved = page.waitForResponse(r => new URL(r.url()).pathname === '/api/me/preferences' && r.request().method() === 'PATCH');
        await group.getByRole('button', { name: 'Deutsch', exact: true }).click();
        assert.equal((await saved).status(), 200); assert.deepEqual((await saved).request().postDataJSON(), { lang: 'de' });
        await check(trigger(page)).toHaveAttribute('aria-label', 'Benutzermenü');
        await check(page.getByRole('dialog').getByRole('group', { name: 'Sprache', exact: true })).toBeVisible();
        await check(page.locator('[data-sotai-sidebar] nav[aria-label="Seitenbaum"]')).toBeVisible();
        await g.browser.shot(page, 'language-german-settings');
        await page.keyboard.press('Escape');
        await page.reload(); await check(page.locator('[data-sotai-shell]')).toBeVisible();
        await check(trigger(page)).toHaveAttribute('aria-label', 'Benutzermenü'); await check(page.locator('[data-sotai-sidebar] nav[aria-label="Seitenbaum"]')).toBeVisible();
        await chooseFromUserMenu(page, 'Benutzermenü', 'Allgemein');
        await page.waitForURL(url => url.pathname === '/admin/general');
        await check(page.getByRole('heading', { name: 'Allgemein', exact: true })).toBeVisible();
        await check(page.getByLabel('Standardsprache für Personen, die keine ausgewählt haben')).toBeVisible();
        await g.browser.shot(page, 'language-general-admin');
      });
      // At phone width the buttons wrap inside the dialog instead of running past the screen.
      await g.withPage(g.admin, async page => {
        // The account is German by now, so the phone step names the controls in German.
        await openShell(g, page, f); await page.getByRole('button', { name: /^Seitenleiste (anzeigen|ausblenden)$/ }).first().click(); await check(trigger(page)).toBeVisible(); await chooseFromUserMenu(page, 'Benutzermenü', 'Einstellungen');
        const group = page.getByRole('dialog').getByRole('group', { name: 'Sprache', exact: true }); await check(group).toBeVisible();

        const fit = await group.evaluate(element => ({ overflow: element.scrollWidth > element.clientWidth + 1,
          outside: [...element.querySelectorAll('button')].some(button => button.getBoundingClientRect().right > innerWidth || button.getBoundingClientRect().left < 0) }));

        assert.deepEqual(fit, { overflow: false, outside: false }); await g.browser.shot(page, 'language-phone-settings');
      }, 'light', 'phone');
      // A browser that has stored nothing gets the language from the account.
      await g.withPage(g.admin, async page => {
        await openShell(g, page, f); await check(trigger(page)).toHaveAttribute('aria-label', 'Benutzermenü');
      });
    } finally {
      await g.admin.json('/api/me/preferences', 'PATCH', { lang: 'en' });
    }

    await g.withPage(g.admin, async page => { await openShell(g, page, f); await check(trigger(page)).toHaveAttribute('aria-label', 'User menu'); });
  });
}
