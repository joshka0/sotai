// Real-stack cases for the native quick switcher (docs/foldkit/switcher-failures.md): the openers (SW-01), the hand-off to the
// React dialogs (SW-32, SW-33) and the theme action (SW-28). The browser script in web/src/app/fk/kit/acceptance covers the rest.
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { note } from '../theme/evidence.ts';
import { Gate } from './gate.ts';
import { openShell, type ShellFixture } from './shell-acceptance.ts';

const TAG = 'gateswitchtag';

const switcher = (page: Page) => page.getByRole('dialog', { name: 'Quick switcher', exact: true });

const boxOf = (page: Page) => switcher(page).getByRole('combobox');

async function openByKey(page: Page) {
  await page.keyboard.press('ControlOrMeta+k');
  await check(switcher(page)).toBeVisible(); await check(boxOf(page)).toBeFocused();
}

const caretAtEnd = (page: Page) => boxOf(page).evaluate(element => element instanceof HTMLInputElement && element.selectionStart === element.value.length && element.selectionEnd === element.value.length);

const stored = (page: Page) => page.evaluate(() => localStorage.getItem('sotai:theme'));

export function shellSwitcherAcceptance(g: Gate, fixture: () => ShellFixture) {
  g.test('A5', 'SW-01 Cmd-K opens the switcher with the focus in the box', async () => g.withPage(g.admin, async page => {
    await openShell(g, page, fixture()); await openByKey(page);
    await check(boxOf(page)).toHaveValue(''); assert.equal(await caretAtEnd(page), true);
    await g.browser.shot(page, 'switcher-cmd-k');
  }));
  g.test('A5', 'SW-01 the header button opens the switcher with the focus in the box', async () => g.withPage(g.admin, async page => {
    await openShell(g, page, fixture());
    await page.getByRole('button', { name: 'Search and jump to…', exact: true }).click();
    await check(switcher(page)).toBeVisible(); await check(boxOf(page)).toBeFocused(); await check(boxOf(page)).toHaveValue('');
  }));
  g.test('A5', 'SW-01 a tag chip opens the switcher with the tag query, the focus in the box and the caret after it', async () => g.withPage(g.admin, async page => {
    const f = fixture();
    const id = String((await g.admin.json('/api/pages', 'POST', { parent: f.space, title: 'Switcher tag page', kind: 'doc' })).id);
    await g.admin.json(`/api/pages/${id}`, 'PUT', { markdown: `# Switcher tag page\n\nBody with #${TAG}.\n` });
    await check.poll(async () => JSON.stringify(await g.admin.json(`/api/spaces/${f.space}/tags`)), { timeout: 30_000 }).toContain(TAG);
    await openShell(g, page, f);
    await page.getByRole('button', { name: /^Tags( \d+)?$/ }).click();
    await page.getByRole('button', { name: new RegExp(`^${TAG}( \\d+)?$`) }).click();
    await check(switcher(page)).toBeVisible(); await check(boxOf(page)).toBeFocused();
    await check(boxOf(page)).toHaveValue(`tag:${TAG}`); assert.equal(await caretAtEnd(page), true, 'the caret is after the query');
    await check(switcher(page).getByRole('option', { name: /Switcher tag page/ })).toBeVisible();
  }));

  // The native dialog in the top layer would hide a React dialog opened over it, so the switcher closes first.
  const handoffs = [
    { label: 'Tips', typed: 'Tips', option: /^Tips/, dialog: 'Editor commands', close: 'Escape' },
    { label: 'New base', typed: 'New base', option: /^New base/, dialog: 'New base', close: 'Escape' },
    { label: 'New task board', typed: 'New task board', option: /^New task board/, dialog: 'New page', close: 'Escape' },
    { label: 'Save as base', typed: 'Shell', option: /^Save as base/, dialog: 'Save this search as a base', close: 'Cancel' },
  ] as const;

  for (const handoff of handoffs) g.test('A5', `SW-32/33 ${handoff.label} closes the switcher, opens its dialog once, and closing it does not reopen the switcher`, async () => g.withPage(g.admin, async page => {
    await openShell(g, page, fixture()); await openByKey(page);
    await boxOf(page).fill(handoff.typed);
    await switcher(page).getByRole('option', { name: handoff.option }).first().click();
    const dialog = page.getByRole('dialog', { name: handoff.dialog, exact: true });
    await check(dialog).toHaveCount(1); await check(dialog).toBeVisible(); await check(switcher(page)).toHaveCount(0);
    await page.waitForTimeout(800); await check(dialog).toHaveCount(1); await check(switcher(page)).toHaveCount(0);
    await g.browser.shot(page, `switcher-handoff-${handoff.label.replaceAll(' ', '-').toLowerCase()}`);

    if (handoff.close === 'Escape') await page.keyboard.press('Escape'); else await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
    await check(dialog).toHaveCount(0); await page.waitForTimeout(800);
    await check(switcher(page)).toHaveCount(0); await check(page.getByRole('dialog')).toHaveCount(0);
  }));

  g.test('A5', 'SW-28 the theme action changes the theme on <html>, persists it, and names the new mode next time', async () => g.withPage(g.admin, async page => {
    await openShell(g, page, fixture());
    const html = page.locator('html'); const was = await stored(page); note(`stored theme before: ${was}`);
    await check(html).not.toHaveAttribute('data-theme', /.+/);
    await openByKey(page); await boxOf(page).fill('theme');
    const action = switcher(page).getByRole('option', { name: /^Toggle theme \(now: System\)/ }); await check(action).toBeVisible(); await action.click();
    await check(switcher(page)).toHaveCount(0); await check(html).toHaveAttribute('data-theme', 'light');
    assert.equal(await stored(page), '"light"', 'the choice is stored');
    await page.reload(); await check(page.locator('[data-sotai-shell]')).toBeVisible(); await check(html).toHaveAttribute('data-theme', 'light');
    await openByKey(page); await boxOf(page).fill('theme');
    const next = switcher(page).getByRole('option', { name: /^Toggle theme \(now: Light\)/ }); await check(next).toBeVisible(); await next.click();
    await check(html).toHaveAttribute('data-theme', 'dark'); assert.equal(await stored(page), '"dark"');
    await g.browser.shot(page, 'switcher-theme-dark');
  }));
}
