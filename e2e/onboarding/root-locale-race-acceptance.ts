import assert from 'node:assert/strict';
import fs from 'node:fs';
import { expect as expectPage } from '@playwright/test';
import { z } from 'zod';
import { Gate } from './gate.ts';
import { followDocumentLink } from './root-observation.ts';
import { save } from '../theme/evidence.ts';

const folder = new URL('../../web/src/app/i18n/', import.meta.url);

const languages = fs
  .readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .map((file) => ({
    code: file.slice(0, -5),
    bundle: z.object({ _language: z.string(), trash: z.object({ title: z.string() }) }).parse(JSON.parse(fs.readFileSync(new URL(file, folder), 'utf8'))),
  }));

const source = languages.find((language) => language.code === 'en');

const target = languages.find((language) => language !== source);

if (!source || !target) throw new Error('Language race acceptance needs two shipped UI bundles');

const pair = { source, target };

function latch() {
  let release = () => {};

  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });

  return { wait, release };
}

async function reached(wait: Promise<void>, name: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    await Promise.race([
      wait,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${name} did not arrive in 10 seconds`)), 10_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function rootLocaleRaceAcceptance(g: Gate, fixture: () => { space: string; pageId: string }) {
  for (const order of ['read before choice', 'read during write', 'write before stale read', 'failed write'] as const) {
    g.test('A5', `S3A1-63 ${order} keeps the chosen language in the editor and native page`, async () => {
      const originalUser = z.object({ name: z.string(), lang: z.string().optional() }).parse((await g.admin.state()).user);
      await g.admin.json('/api/me/preferences', 'PATCH', { lang: pair.source.code });

      try {
        await g.withPage(g.admin, async (page) => {
          const read = latch();
          const write = latch();
          const readArrived = latch();
          const writeArrived = latch();
          const writeFinished = latch();
          let holdRead = false;
          let reads = 0;
          let writes = 0;
          await page.route('**/api/auth/state', async (route) => {
            reads++;

            if (!holdRead) {
              await route.continue();

              return;
            }

            holdRead = false;
            const response = await route.fetch();
            readArrived.release();
            await read.wait;
            await route.fulfill({ response });
          });
          await page.route('**/api/me/preferences', async (route) => {
            if (route.request().method() !== 'PATCH' || !('lang' in route.request().postDataJSON())) {
              await route.continue();

              return;
            }

            writes++;
            writeArrived.release();
            await write.wait;

            try {
              if (order === 'failed write')
                await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Preference write failed' }) });
              else await route.fulfill({ response: await route.fetch() });
            } finally {
              writeFinished.release();
            }
          });

          try {
            const { space, pageId } = fixture();
            await g.browser.goto(page, `/s/${space}/p/${pageId}`);
            await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
            const editor = page.locator('.cm-editor').first();
            await expectPage(editor).toBeVisible();
            const originalEditor = await editor.elementHandle();
            assert.ok(originalEditor);
            const menu = page.getByRole('button', { name: 'User menu', exact: true });
            await menu.click();
            await page.getByRole('menuitem', { name: 'Settings', exact: true }).click();
            // A name from the same real profile response proves that it was applied.
            const marker = `Race observer ${order}`;
            await g.admin.json('/api/me/preferences', 'PATCH', { name: marker });

            const startRead = async () => {
              holdRead = true;
              await page.evaluate(() => window.dispatchEvent(new Event('focus')));
              await reached(readArrived.wait, 'Profile refresh');
            };

            if (order === 'read before choice') await startRead();
            await page.getByRole('dialog').getByRole('button', { name: pair.target.bundle._language, exact: true }).click();
            await reached(writeArrived.wait, 'Language PATCH');
            await expectPage(page.locator('html')).toHaveAttribute('lang', pair.target.code);

            if (order === 'failed write') {
              write.release();
              await reached(writeFinished.wait, 'Failed PATCH response');
              await startRead();
            } else if (order !== 'read before choice') await startRead();

            if (order === 'write before stale read') {
              write.release();
              await reached(writeFinished.wait, 'PATCH response');
              await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
            }

            read.release();
            await expectPage(page.locator('#sidebar-user-menu-trigger')).toContainText(marker); // The open modal makes the page behind it inert, so a role query cannot see the trigger.
            await expectPage(page.locator('html')).toHaveAttribute('lang', pair.target.code);
            assert.equal(await page.evaluate(() => localStorage.getItem('sotai:lang')), pair.target.code);
            assert.equal(await originalEditor.evaluate((element) => element.isConnected && element === document.querySelector('.cm-editor')), true);
            await expectPage(editor).toContainText('Root acceptance body.');

            if (order !== 'failed write' && order !== 'write before stale read') {
              write.release();
              await reached(writeFinished.wait, 'PATCH response');
            }

            assert.equal(writes, 1);
            assert.equal(reads, 2, 'an extra profile read masked the intended race');
            await page.keyboard.press('Escape');
            await (await followDocumentLink(page, '/trash')).click();
            await expectPage(page.getByRole('heading', { name: pair.target.bundle.trash.title, exact: true })).toBeVisible();
            await expectPage(page.locator('html')).toHaveAttribute('lang', pair.target.code);
            save(g.c.folder, `root-locale-race-${order.replaceAll(' ', '-')}.json`, {
              order,
              reads,
              writes,
              readApplied: true,
              chosenLanguage: pair.target.code,
            });
            await g.browser.shot(page, `root-locale-race-${order.replaceAll(' ', '-')}`);
          } finally {
            read.release();
            write.release();
            await page.unrouteAll({ behavior: 'wait' });
          }
        });
      } finally {
        await g.admin.json('/api/me/preferences', 'PATCH', { name: originalUser.name, lang: originalUser.lang ?? pair.source.code });
      }
    });
  }
}
