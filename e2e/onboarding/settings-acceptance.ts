import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { createSpace, type Actor } from './api.ts';
import { COMBOS, Gate } from './gate.ts';
import { save } from '../theme/evidence.ts';

/** Every case makes its own spaces, so no other case renames, moves or publishes them. */
export const tag = Date.now().toString(36).slice(-5);

export const settingsRoute = (slug: string, tab = '') => `/s/${slug}/settings${tab ? `?tab=${tab}` : ''}`;

export const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });

export const saveBar = (page: Page) => page.locator('[aria-live="polite"]').filter({ hasText: /unsaved change|No unsaved changes|Saving|Saved at|Not saved/ });

export const saveButton = (page: Page) => page.getByRole('button', { name: /^(Save|Try again|Saving…)$/ });

export const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Site & PDF settings', exact: true });

/** The state the repository holds, as the server states it. */
export async function stored(actor: Actor, slug: string) {
  const state = z
    .object({
      files: z.array(z.object({ file: z.string(), content: z.string(), etag: z.string().nullable() })),
      assets: z.array(z.object({ name: z.string() })),
    })
    .parse(await actor.json(`/api/spaces/${slug}/appearance`));

  return {
    text: (file: string) => state.files.find((item) => item.file === file)?.content ?? '',
    etag: (file: string) => state.files.find((item) => item.file === file)?.etag ?? null,
    assets: state.assets.map((asset) => asset.name),
  };
}

export const publish = (g: Gate, slug: string) => g.admin.json(`/api/nodes/${slug}/publication`, 'PUT');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

export function settingsAcceptance(g: Gate) {
  g.test(
    'A5',
    'SS-20/40/41/82/84 an admin changes the site title and tagline, saves, and both are still there after a reload and in the repository',
    async () => {
      const slug = await createSpace(g.admin, `Settings save ${tag}`);
      await g.withPage(g.admin, async (page) => {
        await g.browser.goto(page, settingsRoute(slug));
        await check(heading(page)).toBeVisible();
        await check(page.getByRole('tab')).toHaveText(['Site', 'Site appearance', 'PDF']);
        await check(saveBar(page)).toContainText('No unsaved changes');
        await check(saveButton(page)).toBeDisabled();
        await field(page, 'Site title').fill('Saved lab title');
        await field(page, 'Tagline').fill('Plans and notes');
        await check(page.getByRole('tab', { name: 'Site •', exact: true })).toBeVisible();
        await check(saveBar(page)).toHaveText('2 unsaved changes: Site title, Tagline');
        const put = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/spaces/${slug}/appearance` && r.request().method() === 'PUT');
        await saveButton(page).click();
        assert.equal((await put).status(), 200);
        await check(saveBar(page)).toHaveText(/^Saved at \d{2}:\d{2}$/);
        await check(saveButton(page)).toBeDisabled();
        await page.reload();
        await check(field(page, 'Site title')).toHaveValue('Saved lab title');
        await check(field(page, 'Tagline')).toHaveValue('Plans and notes');
        await check(page.getByRole('tab', { name: 'Site', exact: true })).toBeVisible();
        assert.deepEqual(JSON.parse((await stored(g.admin, slug)).text('site.json')), { v: 1, title: 'Saved lab title', tagline: 'Plans and notes' });
        await g.browser.shot(page, 'settings-saved');
      });
    },
  );

  g.test(
    'A5',
    'SS-85/86/89 a refused save keeps the draft and says Try again; a save that lost the race to the repository shows Changed elsewhere, and Keep mine then overwrites',
    async () => {
      const slug = await createSpace(g.admin, `Settings race ${tag}`);
      await g.withPage(g.admin, async (page) => {
        await g.browser.goto(page, settingsRoute(slug));
        await check(field(page, 'Site title')).toBeVisible();
        const isPut = (url: URL) => url.pathname === `/api/spaces/${slug}/appearance`;
        let refuse = true;
        await page.route(isPut, (route) =>
          route.request().method() === 'PUT' && refuse ? route.fulfill({ status: 500, json: { error: 'repository is locked' } }) : route.continue(),
        );
        await field(page, 'Site title').fill('Mine');
        await saveButton(page).click();
        await check(saveBar(page)).toContainText('Not saved:');
        await check(saveBar(page)).toContainText('Your changes are kept.');
        await check(saveButton(page)).toHaveText('Try again');
        await check(field(page, 'Site title')).toHaveValue('Mine');
        refuse = false;
        // Another writer commits site.json first: the page's etag (no file yet) is out of date.
        await g.admin.json(`/api/spaces/${slug}/appearance`, 'PUT', {
          changes: [{ file: 'site.json', content: JSON.stringify({ v: 1, title: 'Theirs' }), etag: null }],
        });
        await saveButton(page).click();
        const alert = page.getByRole('alert').filter({ hasText: 'Changed elsewhere' });
        await check(alert).toBeVisible();
        await check(alert).toContainText('site.json');
        await check(field(page, 'Site title')).toHaveValue('Mine');
        await alert.getByRole('button', { name: 'Show diff' }).click();
        await check(alert.getByRole('button', { name: 'Hide diff' })).toHaveAttribute('aria-expanded', 'true');
        await check(alert.getByLabel('Differences')).toContainText('Theirs');
        await check(alert.getByLabel('Differences')).toContainText('Mine');
        await g.browser.shot(page, 'settings-conflict');
        await alert.getByRole('button', { name: 'Keep mine' }).click();
        await check(alert).toHaveCount(0);
        assert.equal(JSON.parse((await stored(g.admin, slug)).text('site.json')).title, 'Theirs', 'Keep mine writes nothing');
        await saveButton(page).click();
        await check(saveBar(page)).toHaveText(/^Saved at/);
        assert.equal(JSON.parse((await stored(g.admin, slug)).text('site.json')).title, 'Mine');
      });
    },
  );

  g.test(
    'A5',
    'SS-01/02/03 an editor sees the no access text and a working link back; a person with no role sees no settings; neither asks for the files',
    async () => {
      const slug = await createSpace(g.admin, `Settings closed ${tag}`);
      const editor = await g.inviteUser(`settings.editor.${tag}@example.com`, [{ node: slug, role: 'editor' }]);
      const stranger = await g.inviteUser(`settings.stranger.${tag}@example.com`);
      await g.withPage(editor, async (page) => {
        const asked: string[] = [];
        page.on('request', (request) => {
          const path = new URL(request.url()).pathname;

          if (/\/(appearance|public-settings)$/.test(path)) asked.push(path);
        });
        await g.browser.goto(page, settingsRoute(slug));
        await check(page.getByText('Only space admins can change the site and PDF settings.')).toBeVisible();
        await check(page.getByRole('tab')).toHaveCount(0);
        await check(field(page, 'Site title')).toHaveCount(0);
        await page.waitForTimeout(500);
        assert.deepEqual(asked, []);
        await page.evaluate(() => {
          (window as unknown as { __settingsMark: boolean }).__settingsMark = true;
        });
        await page.getByRole('link', { name: 'Back to the space', exact: true }).click();
        await page.waitForURL((url) => url.pathname === `/s/${slug}`);
        assert.equal(
          await page.evaluate(() => (window as unknown as { __settingsMark?: boolean }).__settingsMark),
          true,
          'the link did not reload the document',
        );
        await g.browser.shot(page, 'settings-no-access');
      });
      await g.withPage(stranger, async (page) => {
        const asked: string[] = [];
        page.on('request', (request) => {
          const path = new URL(request.url()).pathname;

          if (/\/(appearance|public-settings)$/.test(path)) asked.push(path);
        });
        await page.goto(g.browser.url(settingsRoute(slug)));
        await page.waitForLoadState('networkidle').catch(() => undefined);
        await check(page.getByRole('tab')).toHaveCount(0);
        await check(field(page, 'Site title')).toHaveCount(0);
        await check(saveButton(page)).toHaveCount(0);
        assert.deepEqual(asked, []);
      });
    },
  );

  g.test('A5', 'SS-36 Change… opens the publish dialog of the sidebar once, and Escape closes it', async () => {
    const slug = await createSpace(g.admin, `Settings publish ${tag}`);
    await g.withPage(g.admin, async (page) => {
      await g.browser.goto(page, settingsRoute(slug));
      const change = page.getByRole('button', { name: 'Change…', exact: true });
      await check(change).toBeEnabled();
      await change.click();
      await check(page.getByRole('dialog')).toHaveCount(1);
      await check(page.getByRole('dialog')).toContainText(`Publish “Settings publish ${tag}” as a website`);
      await page.keyboard.press('Escape');
      await check(page.getByRole('dialog')).toHaveCount(0);
    });
  });

  g.test(
    'A5',
    'SS-54/55/70/73/76 the preview needs a public space, shows the draft CSS in its frame, and a real upload and delete change the asset list',
    async () => {
      const slug = await createSpace(g.admin, `Settings preview ${tag}`);
      await g.withPage(g.admin, async (page) => {
        await g.browser.goto(page, settingsRoute(slug, 'appearance'));
        await check(page.getByText('Publish the space to preview the site.')).toBeVisible();
        await check(page.locator('iframe')).toHaveCount(0);
        await publish(g, slug);
        await page.reload();
        const frame = page.frameLocator('iframe[title="Preview of the published site"]');
        await check(frame.locator('body')).toBeVisible();
        await page.getByRole('textbox', { name: 'Site stylesheet (CSS)', exact: true }).click();
        await page.keyboard.type('body { background-color: rgb(1, 2, 3) }');
        await check(frame.locator('body')).toHaveCSS('background-color', 'rgb(1, 2, 3)');
        await check(saveBar(page)).toHaveText('1 unsaved change: site.css');
        await g.browser.shot(page, 'settings-preview');
        const assets = page.getByRole('region', { name: 'Assets', exact: true });
        await check(assets.getByText('No files yet.')).toBeVisible();
        const chooser = page.waitForEvent('filechooser');
        await assets.getByRole('button', { name: 'Upload…' }).click();
        await (await chooser).setFiles({ name: 'Tiny Icon.PNG', mimeType: 'image/png', buffer: PNG });
        await check(page.getByText('Uploaded tiny-icon.png')).toBeVisible();
        await check(assets.getByText('tiny-icon.png', { exact: true })).toBeVisible();
        assert.deepEqual((await stored(g.admin, slug)).assets, ['tiny-icon.png']);
        await assets.getByRole('button', { name: 'Delete tiny-icon.png' }).click();
        const dialog = page.getByRole('dialog', { name: 'Delete tiny-icon.png?' });
        await check(dialog).toBeVisible();
        await page.keyboard.press('Escape');
        await check(dialog).toHaveCount(0);
        await check(assets.getByRole('button', { name: 'Delete tiny-icon.png' })).toBeFocused();
        await assets.getByRole('button', { name: 'Delete tiny-icon.png' }).click();
        await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
        await check(assets.getByText('No files yet.')).toBeVisible();
        assert.deepEqual((await stored(g.admin, slug)).assets, []);
      });
    },
  );

  for (const [mode, viewport] of COMBOS)
    g.test(
      'A5',
      `SS-96/97 the settings page fits ${mode} ${viewport} on each tab with no sideways scroll, the save bar in view, and an editor that follows the theme`,
      async () => {
        const slug = await createSpace(g.admin, `Settings fit ${mode} ${viewport} ${tag}`);
        await publish(g, slug);
        await g.withPage(
          g.admin,
          async (page) => {
            for (const tab of ['site', 'appearance', 'pdf']) {
              await g.browser.goto(page, settingsRoute(slug, tab));
              await check(heading(page)).toBeVisible();

              if (tab !== 'site') await check(page.locator('.cm-editor').first()).toBeVisible();
              else await check(field(page, 'Site title')).toBeVisible();

              const geometry = await page.evaluate(() => {
                const bar = Array.from(document.querySelectorAll('[aria-live="polite"]'))
                  .map((el) => el.parentElement?.getBoundingClientRect())
                  .find(Boolean);

                const editor = document.querySelector('.cm-editor');
                const rgb = editor ? (getComputedStyle(editor).backgroundColor.match(/\d+/g)?.map(Number) ?? []) : [];

                return {
                  page: document.documentElement.scrollWidth,
                  viewport: innerWidth,
                  height: innerHeight,
                  barBottom: bar?.bottom ?? null,
                  editorLuma: rgb.length >= 3 ? (rgb[0]! * 0.2126 + rgb[1]! * 0.7152 + rgb[2]! * 0.0722) / 255 : null,
                };
              });

              assert.ok(geometry.page <= geometry.viewport + 1, `${tab}: page scrolls sideways ${geometry.page} > ${geometry.viewport}`);
              assert.ok(geometry.barBottom !== null && geometry.barBottom <= geometry.height + 1, `${tab}: the save bar is out of view`);

              if (geometry.editorLuma !== null)
                assert.ok(
                  mode === 'dark' ? geometry.editorLuma < 0.5 : geometry.editorLuma > 0.5,
                  `${tab}: the editor does not follow the ${mode} theme (${geometry.editorLuma})`,
                );
              save(g.c.folder, `settings-geometry-${tab}-${mode}-${viewport}.json`, geometry);
              // The space switcher truncates the long space name by design.
              assert.deepEqual(
                (await g.browser.layout(page, `settings-${tab}-${mode}-${viewport}`)).filter((problem) => !problem.startsWith('Settings fit ')),
                [],
              );
              await g.browser.shot(page, `settings-${tab}-${mode}-${viewport}`);
            }
          },
          mode,
          viewport,
        );
      },
    );
}
