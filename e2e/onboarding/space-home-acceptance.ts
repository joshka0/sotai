import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { createSpace, flatten, tree } from './api.ts';
import { heading, makeFolder, makePage, mainOf, row, type Lab } from './folder-acceptance.ts';
import { COMBOS, Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';

export interface Home {
  slug: string;
  name: string;
  plans: Lab;
  roadmapId: string;
  kickoffId: string;
}

export const homeRoute = (slug: string) => `/s/${slug}`;

export const panelOf = (page: Page) => page.getByRole('region', { name: 'About this space', exact: true });

export const sectionTree = (page: Page) => panelOf(page).getByRole('tree', { name: 'Sections of this space', exact: true });

/**
 * A space of its own, so no other case renames or moves its rows: a folder `Plans` with one page, and a page `Kickoff`.
 * Without `root` its home page is trashed, so the space has no root page and shows its listing.
 */
export async function makeHome(g: Gate, name: string, root: boolean): Promise<Home> {
  const slug = await createSpace(g.admin, name);
  const plans = await makeFolder(g, slug, 'Plans');
  const roadmapId = await makePage(g, plans.id, 'Roadmap note');
  const kickoffId = await makePage(g, slug, 'Kickoff');

  if (!root) {
    const home = flatten(await tree(g.admin, slug)).find((item) => item.path === 'index.md');
    assert.ok(home, 'a new space starts with a root index.md');
    await g.admin.json(`/api/pages/${home.id}`, 'DELETE');
    assert.equal(
      flatten(await tree(g.admin, slug)).some((item) => item.path === 'index.md'),
      false,
      'the home page is gone from the tree',
    );
  }

  return { slug, name, plans, roadmapId, kickoffId };
}

export async function openHome(g: Gate, page: Page, home: Home, root: boolean) {
  await g.browser.goto(page, homeRoute(home.slug));
  await check(page.locator('[data-sotai-shell]')).toBeVisible();

  if (root) await check(mainOf(page).locator('.sotai-editor').first()).toBeVisible();
  else await check(heading(page, home.name)).toBeVisible();
  await check(panelOf(page)).toBeVisible();
}

/** How far the shell main scrolls past the end of the panel: a blank screen after the panel makes it large. */
export const trailAfterPanel = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('[data-sotai-main]');
    const panel = document.querySelector('section[aria-label="About this space"]');

    if (!(main instanceof HTMLElement) || !(panel instanceof HTMLElement)) throw new Error('main and panel prerequisite');

    return Math.round(main.scrollHeight - (panel.getBoundingClientRect().bottom - main.getBoundingClientRect().top + main.scrollTop));
  });

export function spaceHomeAcceptance(g: Gate) {
  const labs: Record<string, Promise<Home>> = {};
  const lab = (key: 'root' | 'list') => (labs[key] ??= makeHome(g, key === 'root' ? 'Home lab root' : 'Home lab list', key === 'root'));

  g.test('A5', 'SH-01/14/15/16/17/24 a space with a root page keeps /s/:space, draws the page, then the panel, and the panel ends the screen', async () =>
    g.withPage(g.admin, async (page) => {
      const home = await lab('root');
      await openHome(g, page, home, true);
      assert.equal(new URL(page.url()).pathname, homeRoute(home.slug));
      const editor = await mainOf(page).locator('.sotai-editor').first().boundingBox();
      const panel = await panelOf(page).boundingBox();
      assert.ok(editor && panel);
      assert.ok(panel.y >= editor.y + editor.height - 1, 'the panel is under the page');
      await check(panelOf(page).getByText(/^3 pages · Last updated /)).toBeVisible();
      await check(sectionTree(page).getByRole('treeitem')).toHaveCount(2);
      await check(sectionTree(page).getByRole('treeitem', { name: 'Kickoff', exact: true })).toBeVisible();
      await check(panelOf(page).getByRole('link', { name: /Roadmap note/ })).toHaveAttribute('href', `/s/${home.slug}/p/${home.roadmapId}`);
      await check(page.getByRole('link', { name: 'Import report', exact: true })).toHaveCount(0);
      await check(panelOf(page).getByRole('button', { name: 'New page', exact: true })).toBeVisible();
      const trail = await trailAfterPanel(page);
      assert.ok(trail <= 80, `the screen scrolls ${trail}px past the panel: a blank area follows it`);
      await g.browser.shot(page, 'space-home-root');
    }),
  );

  g.test('A5', 'SH-03/11/17/18 a space without a root page shows its listing once, with the panel under it, no section tree and one set of actions', async () =>
    g.withPage(g.admin, async (page) => {
      const home = await lab('list');
      await openHome(g, page, home, false);
      await check(mainOf(page).locator('.sotai-editor')).toHaveCount(0);

      for (const title of ['Plans', 'Kickoff']) await check(row(page, title)).toBeVisible();
      await check(page.getByRole('tree', { name: 'Sections of this space', exact: true })).toHaveCount(0);
      await check(mainOf(page).getByRole('button', { name: 'New page', exact: true })).toHaveCount(1);
      await check(panelOf(page).getByRole('button', { name: 'New page', exact: true })).toHaveCount(0);
      await check(panelOf(page).getByText(/^2 pages · /)).toBeVisible();
      await check.poll(() => page.title()).not.toMatch(/ · /);
      const box = await panelOf(page).boundingBox();
      const rowBox = await row(page, 'Kickoff').boundingBox();
      assert.ok(box && rowBox);
      assert.ok(box.y >= rowBox.y, 'the panel is under the rows');
      await g.browser.shot(page, 'space-home-listing');
    }),
  );

  g.test('A5', 'SH-04/05/23 a missing space is the space 404, and a 403 on the root page is No access, each with its tab title', async () =>
    g.withPage(g.admin, async (page) => {
      await g.browser.goto(page, homeRoute('home-lab-no-such-space'));
      await check(page.getByText('Space "home-lab-no-such-space" not found.')).toBeVisible();
      await check(page.getByText('404', { exact: true })).toBeVisible();
      await check(page.getByRole('button', { name: 'Request access', exact: true })).toHaveCount(0);
      await check.poll(() => page.title()).toMatch(/^Not found · /);
      const home = await lab('root');
      await page.route(
        (url) => url.pathname === '/api/resolve',
        (route) => route.fulfill({ status: 403, json: { error: 'forbidden' } }),
      );
      await page.route(
        (url) => url.pathname === `/api/spaces/${home.slug}/tree`,
        (route) => route.fulfill({ status: 403, json: { error: 'forbidden' } }),
      );
      await g.browser.goto(page, homeRoute(home.slug));
      await check(page.getByRole('heading', { level: 1, name: 'No access', exact: true })).toBeVisible();
      await check.poll(() => page.title()).toMatch(/^No access · /);
      await check(page.getByText('Kickoff')).toHaveCount(0);
      await check(page.getByText('Plans')).toHaveCount(0);
      await g.browser.shot(page, 'space-home-no-access');
    }),
  );

  g.test('A5', 'SH-12 an imported space links to its report under the page, and the link opens that report', async () =>
    g.withPage(g.admin, async (page) => {
      const home = await lab('root');
      await page.route(
        (url) => url.pathname === '/api/spaces',
        async (route) => {
          const response = await route.fetch();

          const body = z
            .object({ spaces: z.array(z.object({ slug: z.string() }).passthrough()) })
            .passthrough()
            .parse(await response.json());

          await route.fulfill({
            response,
            json: { ...body, spaces: body.spaces.map((space) => (space.slug === home.slug ? { ...space, importJobId: 'job-home-lab' } : space)) },
          });
        },
      );
      await openHome(g, page, home, true);
      const link = page.getByRole('link', { name: 'Import report', exact: true });
      await check(link).toHaveAttribute('href', '/import/job-home-lab');
      const editor = await mainOf(page).locator('.sotai-editor').first().boundingBox();
      const at = await link.boundingBox();
      assert.ok(editor && at);
      assert.ok(at.y >= editor.y + editor.height - 1, 'the report link sits under the page');
      await link.click();
      await page.waitForURL((url) => url.pathname === '/import/job-home-lab');
    }),
  );

  for (const [mode, viewport] of COMBOS)
    g.test(
      'A5',
      `SH-13/24 the space home with a root page and as a listing fits ${mode} ${viewport}: no sideways scroll, no clipped control, no axe violations`,
      async () =>
        g.withPage(
          g.admin,
          async (page) => {
            for (const key of ['root', 'list'] as const) {
              const home = await lab(key);
              await openHome(g, page, home, key === 'root');

              const geometry = await page.evaluate(() => {
                const main = document.querySelector('[data-sotai-main]');

                if (!(main instanceof HTMLElement)) throw new Error('main prerequisite');

                return { page: document.documentElement.scrollWidth, viewport: innerWidth, mainScroll: main.scrollWidth, mainClient: main.clientWidth };
              });

              assert.ok(geometry.page <= geometry.viewport + 1, `${key}: page scrolls sideways ${geometry.page} > ${geometry.viewport}`);
              assert.ok(geometry.mainScroll <= geometry.mainClient + 1, `${key}: main scrolls sideways`);
              save(g.c.folder, `space-home-${key}-geometry-${mode}-${viewport}.json`, geometry);
              assert.deepEqual(await g.browser.layout(page, `space-home-${key}-${mode}-${viewport}`), []);
              assert.deepEqual(
                (await g.browser.axe(page, `space-home-${key}-${mode}-${viewport}`)).map((v) => `${v.id} ${v.targets.join(', ')}`),
                [],
              );

              if (key === 'root') {
                const trail = await trailAfterPanel(page);
                assert.ok(trail <= 80, `${mode} ${viewport}: ${trail}px follow the panel`);
              }

              await g.browser.shot(page, `space-home-${key}-${mode}-${viewport}`);
            }
          },
          mode,
          viewport,
        ),
    );
}
