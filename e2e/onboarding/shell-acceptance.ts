import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor, createSpace, flatten, tree } from './api.ts';
import { COMBOS, Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';
import { followDocumentLink, observeProviders } from './root-observation.ts';
import { folderAcceptance } from './folder-acceptance.ts';
import { folderWritesAcceptance } from './folder-writes-acceptance.ts';
import { inviteAcceptance } from './invite-acceptance.ts';
import { languageAcceptance } from './language-acceptance.ts';
import { settingsAcceptance } from './settings-acceptance.ts';
import { settingsPdfAcceptance } from './settings-pdf-acceptance.ts';
import { spaceHomeAcceptance } from './space-home-acceptance.ts';
import { spaceHomeKeysAcceptance } from './space-home-keys-acceptance.ts';
import { shellFeatureAcceptance } from './shell-features-acceptance.ts';
import { shellLifetimeAcceptance } from './shell-lifetime-acceptance.ts';
import { shellSwitcherAcceptance } from './shell-switcher-acceptance.ts';

export interface ShellFixture {
  space: string;
  otherSpace: string;
  folderPath: string;
  page: string;
  next: string;
  board: string;
  table: string;
  viewer: Actor;
  peer: Actor;
  share: string;
}

export const shellPath = (f: ShellFixture, id = f.page) => `/s/${f.space}/p/${id}`;

export async function openShell(g: Gate, page: Page, f: ShellFixture, id = f.page) {
  await g.browser.goto(page, shellPath(f, id));
  await check(page.locator('[data-sotai-shell]')).toBeVisible();
  await check(page.locator('[data-sotai-main] .sotai-editor').first()).toBeVisible();
}

export async function navigate(page: Page, path: string) {
  await (
    await followDocumentLink(page, path)
  ).evaluate((element) => {
    if (!(element instanceof HTMLAnchorElement)) throw new Error('navigation link prerequisite');
    element.click();
  });
  await page.waitForURL((url) => url.pathname + url.search + url.hash === path);
}

export function shellAcceptance(g: Gate) {
  let f: ShellFixture;
  g.phase('Foldkit native shell acceptance', async () => {
    await g.fresh('foldkit-shell');
    g.admin = await g.http.firstAdmin();
    const space = await createSpace(g.admin, 'Shell workspace');
    const otherSpace = await createSpace(g.admin, 'Other shell workspace');

    const folder = z
      .string()
      .parse((await g.admin.json('/api/folders', 'POST', { parent: space, name: 'A long published ancestor title for header layout' })).id);

    const create = async (title: string, kind = 'doc') => z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: folder, title, kind })).id);
    const page = await create('A long current title that must remain reachable');
    const next = await create('Next shell document');
    const board = await create('Shell board', 'board');
    const table = await create('Shell table', 'table');
    await g.admin.json(`/api/pages/${page}`, 'PUT', {
      markdown:
        '# A long current title that must remain reachable\n\nShell body sentinel.\n\n' +
        Array.from({ length: 80 }, (_, n) => `## Section ${n}\n\nParagraph ${n}.\n`).join('\n'),
    });
    await g.admin.json(`/api/pages/${next}`, 'PUT', { markdown: '# Next shell document\n\nNext private sentinel.\n' });
    const node = flatten(await tree(g.admin, space)).find((node) => node.id === folder);
    assert.ok(node);
    const folderPath = z.string().min(1).parse(node.path);
    const viewer = await g.inviteUser('shell.viewer@example.com', [{ node: space, role: 'viewer' }]);
    const peer = await g.inviteUser('shell.peer@example.com', [{ node: space, role: 'editor' }]);
    const share = z.string().parse((await g.admin.json(`/api/nodes/${page}/share-links`, 'POST', {})).token);
    f = { space, otherSpace, folderPath, page, next, board, table, viewer, peer, share };
  });

  for (const [mode, viewport] of COMBOS)
    g.test('A5', `S3B-01/13/14/15/16/19/20/38/69 native geometry ${mode} ${viewport}`, async () =>
      g.withPage(
        g.admin,
        async (page) => {
          await openShell(g, page, f);
          await check(page.locator('header')).toHaveCount(1);
          await check(page.locator('[data-sotai-sidebar]')).toHaveCount(1);
          const title = page.locator('header').getByRole('button', { name: 'A long current title that must remain reachable', exact: true });
          await check(title).toBeVisible();
          await check(page.getByRole('button', { name: 'Search and jump to…', exact: true })).toHaveCount(1);

          const geometry = await page.evaluate(() => {
            const frame = document.querySelector('[data-sotai-shell]');
            const main = document.querySelector('[data-sotai-main]');
            const nav = document.querySelector('header nav');
            const props = document.querySelector('[data-header-properties-slot]');

            if (!(frame instanceof HTMLElement) || !(main instanceof HTMLElement) || !(nav instanceof HTMLElement) || !(props instanceof HTMLElement))
              throw new Error('shell geometry prerequisite');
            const r = props.getBoundingClientRect();
            const n = nav.getBoundingClientRect();

            return {
              outerWidth: document.documentElement.scrollWidth,
              viewport: innerWidth,
              outerHeight: document.documentElement.scrollHeight,
              height: innerHeight,
              mainScroll: getComputedStyle(main).overflowY,
              propertiesAdjacent: nav.nextElementSibling === props,
              overlap: n.right > r.left + 1,
              propertiesRight: r.right,
              headerHeight: document.querySelector('header')?.getBoundingClientRect().height,
            };
          });

          assert.ok(geometry.outerWidth <= geometry.viewport + 1);
          assert.ok(geometry.outerHeight <= geometry.height + 1);
          assert.equal(geometry.mainScroll, 'auto');
          assert.equal(geometry.propertiesAdjacent, true);
          assert.equal(geometry.overlap, false);
          assert.ok(geometry.propertiesRight <= geometry.viewport);
          assert.equal(geometry.headerHeight, 56);
          const more = page.locator('header').getByRole('button', { name: 'More actions', exact: true });

          if (viewport === 'phone') {
            await check(more).toBeVisible();
            await more.click();
          }

          await check(page.getByRole('button', { name: 'History', exact: true }).filter({ visible: true })).toHaveCount(1);
          await page.keyboard.press('Escape');
          save(g.c.folder, `shell-geometry-${mode}-${viewport}.json`, geometry);
          assert.deepEqual(
            (await g.browser.axe(page, `shell-${mode}-${viewport}`)).map((v) => v.id),
            [],
          );
          await g.browser.shot(page, `shell-${mode}-${viewport}`);
        },
        mode,
        viewport,
      ),
    );

  g.test('A5', 'S3B-23/31/33/35/36/37/39/41 width and collapse persist without replacing sidebar or editor', async () =>
    g.withPage(g.admin, async (page) => {
      await openShell(g, page, f);
      await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
      const editor = await page.locator('.cm-editor').elementHandle();
      const sidebar = await page.locator('[data-sotai-sidebar]').elementHandle();
      assert.ok(editor && sidebar);
      const handle = page.getByRole('separator', { name: 'Resize the sidebar', exact: true });
      await handle.focus();
      await page.keyboard.press('End');
      await check(handle).toHaveAttribute('aria-valuenow', '520');
      await page.keyboard.press('Home');
      await check(handle).toHaveAttribute('aria-valuenow', '220');
      await page.keyboard.press('ArrowRight');
      await check(handle).toHaveAttribute('aria-valuenow', '236');
      await handle.dblclick();
      await check(handle).toHaveAttribute('aria-valuenow', '280');
      const box = await handle.boundingBox();
      assert.ok(box);
      await page.mouse.move(box.x + box.width / 2, box.y + 50);
      await page.mouse.down();
      await page.mouse.move(420, 250);
      await check(handle).toHaveAttribute('aria-valuenow', String(Math.round(280 + 420 - (box.x + box.width / 2))));
      await page.mouse.move(900, 300);
      await check(handle).toHaveAttribute('aria-valuenow', '520');
      await page.mouse.up();
      await check.poll(() => page.evaluate(() => localStorage.getItem('sotai:sidebar-width'))).toBe('520');
      await page.getByRole('button', { name: 'Hide sidebar', exact: true }).click();
      await check(handle).not.toBeVisible();
      assert.equal(await sidebar.evaluate((el) => el.isConnected), true);
      assert.equal(await editor.evaluate((el) => el.isConnected && el === document.querySelector('.cm-editor')), true);
      await check.poll(() => page.evaluate(() => localStorage.getItem('sotai:sidebar-collapsed'))).toBe('true');
      await page.reload();
      await check(page.getByRole('button', { name: 'Show sidebar', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Show sidebar', exact: true }).click();
      await check(handle).toHaveAttribute('aria-valuenow', '520');
      await g.browser.shot(page, 'shell-persisted-width');
    }),
  );

  g.test('A5', 'S3B-17/24/25/26/27/28/29/30 drawer keeps query changes and closes for pathname and desktop', async () =>
    g.withPage(
      g.admin,
      async (page) => {
        await openShell(g, page, f);
        const side = page.locator('[data-sotai-sidebar]');
        await check(side).not.toBeVisible();
        const toggle = page.locator('[data-sotai-sidebar-toggle]');
        await toggle.click();
        await check(side).toBeVisible();
        await check(page.getByRole('separator')).not.toBeVisible();
        await navigate(page, `${shellPath(f)}?row=two#section-30`);
        await check(side).toBeVisible();
        await side.getByRole('button', { name: 'Space menu', exact: true }).focus();
        await page.keyboard.press('Alt+t');
        await check(side).not.toBeVisible();
        await check(toggle).toBeFocused();
        await page.keyboard.press('Alt+t');
        await check(side).toBeVisible();
        await page.locator('.bg-overlay').click({ position: { x: 380, y: 30 }, force: true });
        await check(side).not.toBeVisible();
        await toggle.click();
        await check(side).toBeVisible();
        await navigate(page, shellPath(f, f.next));
        await check(side).not.toBeVisible();
        await check(page.locator('.bg-overlay')).toHaveCount(0);
        await toggle.click();
        await page.setViewportSize({ width: 1024, height: 844 });
        await check(page.locator('.bg-overlay')).not.toBeVisible();
        await page.locator('[data-sotai-main]').focus();
        await check(page.locator('[data-sotai-main]')).toBeFocused();
        await g.browser.shot(page, 'shell-drawer-breakpoint');
      },
      'dark',
      'phone',
    ),
  );

  g.test('A5', 'S3B-07/08/11/12/22/44/45/46/47/48/49/51/52/53/55/96 editor shortcuts and shell updates retain the same owners', async () =>
    g.withPage(g.admin, async (page) => {
      await observeProviders(page);
      let events = 0;
      let collab = 0;
      page.on('websocket', (socket) => {
        const p = new URL(socket.url()).pathname;

        if (p === '/events') events++;

        if (p === `/collab/${f.page}`) collab++;
      });
      await openShell(g, page, f);
      await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
      const editor = await page.locator('.cm-editor').elementHandle();
      assert.ok(editor);
      const content = page.locator('.cm-content');
      await content.click();
      await page.keyboard.press('ControlOrMeta+b');
      assert.equal(await page.evaluate(() => localStorage.getItem('sotai:sidebar-collapsed')), null);
      const before = await content.innerText();
      await page.keyboard.press('Alt+t');
      await check(page.getByRole('button', { name: 'Show sidebar', exact: true })).toBeVisible();
      assert.equal(await content.innerText(), before);
      await page.keyboard.press('ControlOrMeta+k');
      const search = page.getByRole('dialog').filter({ has: page.getByRole('combobox') });
      await check(search).toBeVisible();
      await check(search.getByRole('combobox')).toHaveValue('');
      await search.getByRole('combobox').fill('tag:notes/日本語');
      await check(search.getByRole('combobox')).toHaveValue('tag:notes/日本語');
      await page.keyboard.press('Escape');
      await check(search.getByRole('combobox')).toHaveValue('');
      await page.keyboard.press('Escape');
      await check(search).toHaveCount(0);
      await page.getByRole('button', { name: 'Search and jump to…', exact: true }).click();
      await check(search.getByRole('combobox')).toHaveValue('');
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.dispatchEvent(new CustomEvent('sotai:search-request', { detail: { query: 'tag:notes/日本語' } })));
      await check(search.getByRole('combobox')).toHaveValue('tag:notes/日本語');
      await page.keyboard.press('Escape');
      await check(search.getByRole('combobox')).toHaveValue('');
      await page.keyboard.press('Escape');
      await check(search).toHaveCount(0);
      await navigate(page, `${shellPath(f)}?keep=1#section-2`);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      assert.equal(await editor.evaluate((el) => el.isConnected && el === document.querySelector('.cm-editor')), true);
      await check.poll(() => page.evaluate(() => window.__foldkitAcceptance.authProviders)).toBe(1);
      assert.equal(events, 1);
      assert.equal(collab, 1);
      await g.browser.shot(page, 'shell-shortcuts-retained-editor');
    }),
  );

  for (const end of ['collapse', 'route', 'breakpoint'] as const)
    g.test('A5', `S3B-36/40/41/42 real drag ${end} restores cursor and rejects late pointer movement`, async () =>
      g.withPage(g.admin, async (page) => {
        await openShell(g, page, f);
        const handle = page.locator('[role="separator"]');
        const box = await handle.boundingBox();
        assert.ok(box);
        const original = await page.evaluate(() => ({ cursor: document.body.style.cursor, select: document.body.style.userSelect }));
        await page.mouse.move(box.x + box.width / 2, box.y + 50);
        await page.mouse.down();
        await check.poll(() => page.evaluate(() => document.body.style.cursor)).toBe('col-resize');

        if (end === 'collapse') await page.keyboard.press('Alt+t');
        else if (end === 'route') await navigate(page, shellPath(f, f.next));
        else await page.setViewportSize({ width: 390, height: 844 });
        await check.poll(() => page.evaluate(() => ({ cursor: document.body.style.cursor, select: document.body.style.userSelect }))).toEqual(original);
        const width = await handle.getAttribute('aria-valuenow');
        await page.mouse.move(700, 300);
        await page.mouse.up();
        await check(handle).toHaveAttribute('aria-valuenow', width ?? 'missing');
        await g.browser.shot(page, `shell-drag-${end}`);
      }),
    );
  shellFeatureAcceptance(g, () => f);
  shellLifetimeAcceptance(g, () => f);
  shellSwitcherAcceptance(g, () => f);
  folderAcceptance(g, () => f);
  folderWritesAcceptance(g, () => f);
  languageAcceptance(g, () => f);
  inviteAcceptance(g);
  settingsAcceptance(g);
  settingsPdfAcceptance(g);
  spaceHomeAcceptance(g);
  spaceHomeKeysAcceptance(g);
}
