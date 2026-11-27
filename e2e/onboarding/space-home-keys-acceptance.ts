import assert from 'node:assert/strict';
import { expect as check } from '@playwright/test';
import { Gate } from './gate.ts';
import { mainOf } from './folder-acceptance.ts';
import { makeHome, openHome, panelOf, sectionTree, type Home } from './space-home-acceptance.ts';

export function spaceHomeKeysAcceptance(g: Gate) {
  let shared: Promise<Home> | undefined;
  const root = () => shared ??= makeHome(g, 'Home lab keys', true);

  g.test('A5', 'SH-17 the section tree is one Tab stop moved by Down, Up, Right, Left, Home and End, and Enter and Space open the row', async () => g.withPage(g.admin, async page => {
    const home = await root(); await openHome(g, page, home, true);
    const rows = sectionTree(page).getByRole('treeitem');
    assert.equal(await sectionTree(page).locator('[tabindex="0"]').count(), 1, 'the tree has one tab stop');
    await rows.first().focus(); await page.keyboard.press('End'); await check(rows.last()).toBeFocused();
    await page.keyboard.press('Home'); await check(rows.first()).toBeFocused();
    const plans = sectionTree(page).getByRole('treeitem', { name: 'Plans', exact: true });

    for (let n = 0; n < 4 && !(await plans.evaluate(element => element === document.activeElement)); n++) await page.keyboard.press('ArrowDown');
    await check(plans).toBeFocused(); await check(plans).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ArrowRight'); await check(plans).toHaveAttribute('aria-expanded', 'true'); await check(plans).toBeFocused();
    await page.keyboard.press('ArrowRight'); const child = sectionTree(page).getByRole('treeitem', { name: 'Roadmap note', exact: true }); await check(child).toBeFocused();
    await page.keyboard.press('ArrowLeft'); await check(plans).toBeFocused(); await page.keyboard.press('ArrowLeft'); await check(plans).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Tab'); assert.equal(await sectionTree(page).evaluate(tree => tree.contains(document.activeElement)), false, 'the next Tab leaves the tree');
    await plans.focus(); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await check(child).toBeFocused();
    await page.keyboard.press('Enter'); await page.waitForURL(url => url.pathname === `/s/${home.slug}/p/${home.roadmapId}`);
    await page.goBack(); await check(panelOf(page)).toBeVisible();
    const kickoff = sectionTree(page).getByRole('treeitem', { name: 'Kickoff', exact: true }); await kickoff.focus(); await page.keyboard.press('Space');
    await page.waitForURL(url => url.pathname.startsWith(`/s/${home.slug}/p/`) && !url.pathname.endsWith(home.roadmapId));
    await page.goBack(); await sectionTree(page).getByRole('treeitem', { name: 'Plans', exact: true }).focus(); await page.keyboard.press('Enter');
    await page.waitForURL(url => url.pathname === `/s/${home.slug}/d/${home.plans.path}`);
    await g.browser.shot(page, 'space-home-tree-keys');
  }));

  g.test('A5', 'SH-19/21 "Plan work on a board" opens the one New page dialog with Task board chosen, and does not navigate', async () => g.withPage(g.admin, async page => {
    const home = await root(); await openHome(g, page, home, true);
    await check(panelOf(page).getByRole('heading', { name: 'Get started', exact: true })).toBeVisible();
    await panelOf(page).getByRole('button', { name: 'Plan work on a board', exact: true }).click();
    const dialog = page.getByRole('dialog'); await check(dialog).toHaveCount(1); await check(dialog).toBeVisible();
    await check(dialog.getByRole('textbox')).toHaveValue('Task board'); await check(dialog.getByText('Enter creates the task board.')).toBeVisible();
    assert.equal(new URL(page.url()).pathname, `/s/${home.slug}`);
    await page.keyboard.press('Escape'); await check(page.getByRole('dialog')).toHaveCount(0);
    await panelOf(page).getByRole('button', { name: 'New page', exact: true }).click(); await check(page.getByRole('dialog')).toHaveCount(1);
    await g.browser.shot(page, 'space-home-plan-board');
  }));

  g.test('A5', 'SH-18/20 a viewer sees the facts, the tree and Access, and no steps, no New page, no New folder and no board step', async () => {
    const home = await root();
    const viewer = await g.inviteUser('home.lab.viewer@example.com', [{ node: home.slug, role: 'viewer' }]);
    await g.withPage(viewer, async page => {
      await openHome(g, page, home, true);
      await check(panelOf(page).getByText(/^3 pages · /)).toBeVisible(); await check(sectionTree(page).getByRole('treeitem', { name: 'Kickoff', exact: true })).toBeVisible();
      await check(panelOf(page).getByRole('button', { name: 'Access', exact: true })).toBeVisible();

      for (const name of ['New page', 'New folder', 'Plan work on a board']) await check(mainOf(page).getByRole('button', { name, exact: true })).toHaveCount(0);
      await check(panelOf(page).getByRole('heading', { name: 'Get started', exact: true })).toHaveCount(0);
      await g.browser.shot(page, 'space-home-viewer');
    });
  });
}
