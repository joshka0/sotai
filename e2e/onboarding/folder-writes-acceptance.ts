import assert from 'node:assert/strict';
import { expect as check } from '@playwright/test';
import { flatten, tree } from './api.ts';
import { Gate } from './gate.ts';
import { folderRoute, makeFolder, makePage, mainOf, openFolder, row } from './folder-acceptance.ts';
import type { ShellFixture } from './shell-acceptance.ts';

const hold = () => {
  let release: () => void = () => undefined;

  const released = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { release, released };
};

export function folderWritesAcceptance(g: Gate, fixture: () => ShellFixture) {
  const titled = async (space: string, title: string) => flatten(await tree(g.admin, space)).find((item) => item.title === title);

  g.test(
    'A5',
    'FV-14/17/18 New folder: blank names cannot be sent, a refused write keeps the dialog and the name, one write is sent while busy, success shows in the listing and the sidebar',
    async () =>
      g.withPage(g.admin, async (page) => {
        const f = fixture();
        const lab = await makeFolder(g, f.space, 'Create lab');
        await openFolder(g, page, f.space, lab.path, 'Create lab');
        await mainOf(page).getByRole('button', { name: 'New folder', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'New folder', exact: true });
        await check(dialog).toBeVisible();
        const create = dialog.getByRole('button', { name: 'Create', exact: true });
        const name = dialog.getByRole('textbox', { name: 'Name', exact: true });
        await check(create).toBeDisabled();
        await name.fill('   ');
        await check(create).toBeDisabled();
        await name.fill('Retros');
        await check(create).toBeEnabled();
        const refused = hold();
        let posts = 0;
        const isCreate = (url: URL) => url.pathname === '/api/folders';
        await page.route(isCreate, async (route) => {
          if (route.request().method() !== 'POST') {
            await route.continue();

            return;
          }

          posts++;
          await refused.released;
          await route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ error: 'You cannot create folders here' }) });
        });
        await create.click();
        await check(create).toBeDisabled();
        await name.press('Enter');
        assert.equal(posts, 1, 'one write while the first is on its way');
        refused.release();
        await check(dialog.getByRole('alert')).toHaveText('You cannot create folders here');
        await check(dialog).toBeVisible();
        await check(name).toHaveValue('Retros');
        await check(create).toBeEnabled();
        assert.equal(await titled(f.space, 'Retros'), undefined, 'a refused write creates nothing');
        await page.unroute(isCreate);
        const saved = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/folders' && r.request().method() === 'POST');
        await create.click();
        assert.equal((await saved).status(), 201);
        await check(dialog).toHaveCount(0);
        await check(row(page, 'Retros')).toBeVisible();
        const made = await titled(f.space, 'Retros');
        assert.ok(made?.path, 'Retros is in the tree');
        assert.ok(made.path.startsWith(`${lab.path}/`), `Retros is under ${lab.path}`);
        const parentToggle = page.locator(`[data-sotai-sidebar] [data-folder-path="${lab.path}"] [data-row-action="toggle"][aria-expanded="false"]`).first();

        if (await parentToggle.count()) await parentToggle.click();
        await check(page.locator(`[data-sotai-sidebar] [data-folder-path="${made.path}"]`)).toHaveCount(1);
        await g.browser.shot(page, 'folder-new-folder');
      }),
  );

  g.test(
    'A5',
    'FV-15 Move offers the space root and folders outside this folder, moves it for real, lands on the space home and leaves the old address a 404',
    async () =>
      g.withPage(g.admin, async (page) => {
        const f = fixture();
        const source = await makeFolder(g, f.space, 'Move source');
        const target = await makeFolder(g, f.space, 'Move target');
        const below = await makeFolder(g, f.space, 'Move below', source.id);
        await makePage(g, source.id, 'Moving page');
        await openFolder(g, page, f.space, source.path, 'Move source');
        await mainOf(page).getByRole('button', { name: 'Move folder', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Move folder', exact: true });
        await check(dialog).toBeVisible();
        const destination = dialog.getByRole('combobox', { name: 'Destination', exact: true });
        const options = await destination.locator('option').allTextContents();
        assert.ok(options.includes('Space root') && options.includes(target.path), `destinations ${options.join(', ')}`);
        assert.deepEqual(
          options.filter((path) => path === source.path || path.startsWith(`${source.path}/`)),
          [],
          'never itself or below itself',
        );
        assert.ok(!options.includes(below.path));
        await destination.selectOption({ label: target.path });
        const moved = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/move') && r.request().method() === 'POST');
        await dialog.getByRole('button', { name: 'Move', exact: true }).click();
        assert.equal((await moved).status(), 200);
        await g.browser.onSpaceHome(page, f.space);
        await check(dialog).toHaveCount(0);
        const after = await titled(f.space, 'Move source');
        assert.ok(after?.path, 'Move source is in the tree');
        assert.ok(after.path.startsWith(`${target.path}/`), `Move source is now under ${target.path}, was ${after.path}`);
        await check(page.locator(`[data-sotai-sidebar] [data-folder-path="${source.path}"]`)).toHaveCount(0);
        await g.browser.goto(page, folderRoute(f.space, source.path));
        await check(page.getByText(/^No such folder/)).toBeVisible();
        await openFolder(g, page, f.space, after.path, 'Move source');
        await check(row(page, 'Moving page')).toBeVisible();
        await g.browser.shot(page, 'folder-moved');
      }),
  );

  g.test(
    'A5',
    'FV-16 Delete asks first: Escape and Cancel delete nothing, the confirmation deletes this folder for real and lands on the space home',
    async () =>
      g.withPage(g.admin, async (page) => {
        const f = fixture();
        const lab = await makeFolder(g, f.space, 'Delete lab');
        await makePage(g, lab.id, 'Doomed page');
        const keep = await makeFolder(g, f.space, 'Delete keep');
        await openFolder(g, page, f.space, lab.path, 'Delete lab');
        const open = () => mainOf(page).getByRole('button', { name: 'Delete folder', exact: true }).click();
        const dialog = page.getByRole('dialog', { name: 'Delete this folder and all its contents?', exact: true });
        await open();
        await check(dialog).toBeVisible();
        await check(
          dialog.getByText('Every page below this folder will move to the trash. Restoring it creates fresh nodes with current access.'),
        ).toBeVisible();
        assert.ok(await titled(f.space, 'Delete lab'), 'opening the dialog deleted nothing');
        await page.keyboard.press('Escape');
        await check(dialog).toHaveCount(0);
        assert.ok(await titled(f.space, 'Delete lab'), 'Escape deleted nothing');
        await open();
        await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
        await check(dialog).toHaveCount(0);
        assert.ok(await titled(f.space, 'Delete lab'), 'Cancel deleted nothing');
        await open();
        const gone = page.waitForResponse((r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/api/nodes/${encodeURIComponent(lab.id)}`);
        await dialog.getByRole('button', { name: 'Delete folder', exact: true }).click();
        assert.equal((await gone).status(), 200);
        await g.browser.onSpaceHome(page, f.space);
        assert.equal(await titled(f.space, 'Delete lab'), undefined);
        assert.equal(await titled(f.space, 'Doomed page'), undefined);
        assert.ok(await titled(f.space, 'Delete keep'), 'a sibling folder stays');
        await check(page.locator(`[data-sotai-sidebar] [data-folder-path="${lab.path}"]`)).toHaveCount(0);
        await check(page.locator(`[data-sotai-sidebar] [data-folder-path="${keep.path}"]`)).toHaveCount(1);
        await g.browser.shot(page, 'folder-deleted');
      }),
  );
}
