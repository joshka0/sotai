import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { flatten, tree } from './api.ts';
import { COMBOS, Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';
import type { ShellFixture } from './shell-acceptance.ts';

export interface Lab {
  id: string;
  path: string;
  title: string;
}

export const folderRoute = (space: string, path: string) => `/s/${space}/d/${path}`;

export const mainOf = (page: Page) => page.locator('[data-sotai-main]');

export const heading = (page: Page, title: string) => mainOf(page).getByRole('heading', { level: 1, name: title, exact: true });

export const row = (page: Page, title: string) => mainOf(page).getByRole('button', { name: title, exact: true });

export const writeButtons = ['New page', 'New folder', 'Move folder', 'Delete folder'] as const;

/** A real folder in `parent` (a space slug or folder id), found again in the real tree for its path. */
export async function makeFolder(g: Gate, space: string, title: string, parent = space): Promise<Lab> {
  const id = z.string().parse((await g.admin.json('/api/folders', 'POST', { parent, name: title })).id);
  const node = flatten(await tree(g.admin, space)).find((item) => item.id === id);
  assert.ok(node?.path, `folder ${title} is in the tree`);

  return { id, path: node.path, title };
}

export async function makePage(g: Gate, parent: string, title: string, kind = 'doc') {
  return z.string().parse((await g.admin.json('/api/pages', 'POST', { parent, title, kind })).id);
}

export async function openFolder(g: Gate, page: Page, space: string, path: string, title: string) {
  await g.browser.goto(page, folderRoute(space, path));
  await check(page.locator('[data-sotai-shell]')).toBeVisible();
  await check(heading(page, title)).toBeVisible();
}

export function folderAcceptance(g: Gate, fixture: () => ShellFixture) {
  g.test(
    'A5',
    'FV-06/07/08/09 a real folder link lists its entries in the shell main, and rows, Back, Forward and Enter navigate without a document load',
    async () =>
      g.withPage(g.admin, async (page) => {
        const f = fixture();
        const lab = await makeFolder(g, f.space, 'Folder lab');
        const inner = await makeFolder(g, f.space, 'Inner lab', lab.id);
        const plan = await makePage(g, lab.id, 'Lab plan');
        const table = await makePage(g, lab.id, 'Lab table', 'table');
        await makePage(g, lab.id, 'Lab board', 'board');
        await makePage(g, inner.id, 'Inner page');
        await openFolder(g, page, f.space, lab.path, 'Folder lab');
        await check(mainOf(page).locator('.sotai-editor')).toHaveCount(0);
        await check.poll(() => page.title()).toContain('Folder lab');
        await check(page.locator('header')).toContainText('Folder lab');

        for (const title of ['Lab plan', 'Lab table', 'Lab board', 'Inner lab']) await check(row(page, title)).toBeVisible();
        await page.evaluate(() => {
          (window as unknown as { __folderMark: boolean }).__folderMark = true;
        });
        await row(page, 'Inner lab').click();
        await page.waitForURL((url) => url.pathname === folderRoute(f.space, inner.path));
        await check(heading(page, 'Inner lab')).toBeVisible();
        await check(row(page, 'Inner page')).toBeVisible();
        await check.poll(() => page.title()).toContain('Inner lab');
        await page.goBack();
        await page.waitForURL((url) => url.pathname === folderRoute(f.space, lab.path));
        await check(heading(page, 'Folder lab')).toBeVisible();
        await page.goForward();
        await page.waitForURL((url) => url.pathname === folderRoute(f.space, inner.path));
        await check(heading(page, 'Inner lab')).toBeVisible();
        await page.goBack();
        await row(page, 'Lab plan').click();
        await page.waitForURL((url) => url.pathname === `/s/${f.space}/p/${plan}`);
        await check(page.locator('[data-sotai-main] .sotai-editor').first()).toBeVisible();
        await page.goBack();
        await check(heading(page, 'Folder lab')).toBeVisible();
        await row(page, 'Lab table').focus();
        await page.keyboard.press('Enter');
        await page.waitForURL((url) => url.pathname === `/s/${f.space}/p/${table}`);
        assert.equal(
          await page.evaluate(() => (window as unknown as { __folderMark?: boolean }).__folderMark),
          true,
          'the folder links did not reload the document',
        );
        await g.browser.shot(page, 'folder-rows-history');
      }),
  );

  g.test('A5', 'FV-04 a missing space, a missing folder and a page path are 404 screens, not listings', async () =>
    g.withPage(g.admin, async (page) => {
      const f = fixture();
      await g.browser.goto(page, folderRoute('folder-no-such-space', 'x'));
      await check(page.getByText('Space "folder-no-such-space" not found.')).toBeVisible();
      await check(page.getByText('404', { exact: true })).toBeVisible();
      await g.browser.goto(page, folderRoute(f.space, `${f.folderPath}/nope`));
      await check(page.getByText(/^No such folder/)).toBeVisible();
      await check(page.getByRole('heading', { level: 1 })).toHaveCount(0);
      const planPath = flatten(await tree(g.admin, f.space)).find((item) => item.id === f.page)?.path;
      assert.ok(planPath);
      await g.browser.goto(page, folderRoute(f.space, planPath));
      await check(page.getByText(/^No such folder/)).toBeVisible();
      await g.browser.shot(page, 'folder-404');
    }),
  );

  g.test('A5', 'FV-01/04 the folder shows Loading while its tree is held, then a load failure with Retry that recovers', async () =>
    g.withPage(g.admin, async (page) => {
      const f = fixture();
      const treeUrl = (url: URL) => url.pathname === `/api/spaces/${f.space}/tree`;
      let release: () => void = () => undefined;

      const held = new Promise<void>((resolve) => {
        release = resolve;
      });

      await page.route(treeUrl, async (route) => {
        await held;
        await route.continue();
      });
      const loading = page.goto(new URL(folderRoute(f.space, f.folderPath), g.stack.base).href);
      await check(mainOf(page).getByText('Loading…')).toBeVisible();
      await check(page.getByRole('heading', { level: 1 })).toHaveCount(0);
      release();
      await loading;
      await check(heading(page, 'A long published ancestor title for header layout')).toBeVisible();
      await page.unroute(treeUrl);
      let failing = true;
      await page.route(treeUrl, (route) => (failing ? route.abort('failed') : route.continue()));
      await page.reload();
      await check(mainOf(page).getByText(/Could not load the folder\./)).toBeVisible({ timeout: 40_000 });
      failing = false;
      await mainOf(page).getByRole('button', { name: 'Retry', exact: true }).click();
      await check(heading(page, 'A long published ancestor title for header layout')).toBeVisible();
      await g.browser.shot(page, 'folder-retry');
    }),
  );

  g.test(
    'A5',
    'FV-03 a person with no role in a private space sees a 404 and no rows, and a 403 shows the no access screen with a working request',
    async () => {
      const f = fixture();
      const secret = await g.admin.json('/api/spaces', 'POST', { name: 'Folder private space' });
      const slug = z.string().parse(secret.slug);
      const lab = await makeFolder(g, slug, 'Private lab');
      await makePage(g, lab.id, 'Private page');
      const outsider = await g.inviteUser('folder.outsider@example.com', [{ node: f.space, role: 'viewer' }]);
      await g.withPage(outsider, async (page) => {
        await g.browser.goto(page, folderRoute(slug, lab.path));
        await check(page.getByText('404', { exact: true })).toBeVisible();
        await check(page.getByText('Private lab')).toHaveCount(0);
        await check(page.getByText('Private page')).toHaveCount(0);
        await page.route(`**/api/spaces/${slug}/tree`, (route) => route.fulfill({ status: 403, json: { error: 'forbidden' } }));
        await g.browser.goto(page, folderRoute(slug, lab.path));
        await check(page.getByRole('heading', { level: 1, name: 'No access', exact: true })).toBeVisible();
        await check(page.getByText('Private lab')).toHaveCount(0);
        await check(page.getByText('Private page')).toHaveCount(0);
        await check(page.getByText('404', { exact: true })).toHaveCount(0);
        const sent = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/access-requests' && r.request().method() === 'POST');
        await page.getByRole('button', { name: 'Request access', exact: true }).click();
        assert.ok((await sent).ok());
        await check(page.getByText('Request sent — the space administrators will see it.')).toBeVisible();
        await g.browser.shot(page, 'folder-no-access');
      });
    },
  );

  g.test('A5', 'FV-12/13 a viewer sees Access alone, and an owner sees write actions only once the node answer arrives', async () => {
    const f = fixture();
    await g.withPage(f.viewer, async (page) => {
      await openFolder(g, page, f.space, f.folderPath, 'A long published ancestor title for header layout');
      await check(mainOf(page).getByRole('button', { name: 'Access', exact: true })).toBeVisible();

      for (const name of writeButtons) await check(mainOf(page).getByRole('button', { name, exact: true })).toHaveCount(0);
      await mainOf(page).getByRole('button', { name: 'Access', exact: true }).click();
      await check(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await check(page.getByRole('dialog')).toHaveCount(0);
    });
    await g.withPage(g.admin, async (page) => {
      const id = flatten(await tree(g.admin, f.space)).find((item) => item.path === f.folderPath)?.id;
      assert.ok(id);
      const nodeUrl = (url: URL) => url.pathname === `/api/nodes/${encodeURIComponent(id)}`;
      let release: () => void = () => undefined;

      const held = new Promise<void>((resolve) => {
        release = resolve;
      });

      await page.route(nodeUrl, async (route) => {
        await held;
        await route.continue();
      });
      await g.browser.goto(page, folderRoute(f.space, f.folderPath));
      await check(heading(page, 'A long published ancestor title for header layout')).toBeVisible();

      for (const name of [...writeButtons, 'Access']) await check(mainOf(page).getByRole('button', { name, exact: true })).toHaveCount(0);
      release();

      for (const name of [...writeButtons, 'Access']) await check(mainOf(page).getByRole('button', { name, exact: true })).toBeVisible();
    });
  });

  for (const [mode, viewport] of COMBOS)
    g.test('A5', `FV-11 the folder listing and its dialog fit ${mode} ${viewport} with no sideways scroll and no axe violations`, async () =>
      g.withPage(
        g.admin,
        async (page) => {
          const f = fixture();
          const title = 'A long published ancestor title for header layout';
          await openFolder(g, page, f.space, f.folderPath, title);
          await check(row(page, 'Next shell document')).toBeVisible();

          const geometry = await page.evaluate(() => {
            const main = document.querySelector('[data-sotai-main]');

            if (!(main instanceof HTMLElement)) throw new Error('main prerequisite');

            return { page: document.documentElement.scrollWidth, viewport: innerWidth, mainScroll: main.scrollWidth, mainClient: main.clientWidth };
          });

          assert.ok(geometry.page <= geometry.viewport + 1, `page scrolls sideways ${geometry.page} > ${geometry.viewport}`);
          assert.ok(geometry.mainScroll <= geometry.mainClient + 1, 'main scrolls sideways');
          save(g.c.folder, `folder-geometry-${mode}-${viewport}.json`, geometry);
          // The sidebar row truncates this long title by design; `mainScroll` above covers the folder screen itself.
          assert.deepEqual(
            (await g.browser.layout(page, `folder-${mode}-${viewport}`)).filter((problem) => !problem.startsWith(title.slice(0, 20))),
            [],
          );
          assert.deepEqual(
            (await g.browser.axe(page, `folder-${mode}-${viewport}`)).map((v) => `${v.id} ${v.targets.join(', ')}`),
            [],
          );
          await g.browser.shot(page, `folder-${mode}-${viewport}`);
          await mainOf(page).getByRole('button', { name: 'New folder', exact: true }).click();
          const dialog = page.getByRole('dialog');
          await check(dialog).toBeVisible();
          const box = await dialog.locator('.modal__dialog').boundingBox();
          assert.ok(box);
          assert.ok(box.x >= 0 && box.x + box.width <= (page.viewportSize()?.width ?? 0) + 1, 'dialog fits the viewport');
          assert.deepEqual(
            (await g.browser.axe(page, `folder-dialog-${mode}-${viewport}`)).map((v) => `${v.id} ${v.targets.join(', ')}`),
            [],
          );
          await g.browser.shot(page, `folder-dialog-${mode}-${viewport}`);
        },
        mode,
        viewport,
      ),
    );
}
