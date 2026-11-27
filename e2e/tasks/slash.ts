// Editor steps of the /task command, shared by the cases.
import assert from 'node:assert/strict';
import { type Page } from '@playwright/test';
import { type World } from './client.ts';

/** A host page open in Live edit with the caret on a new empty line. */
export async function openHost(w: World, who: { cookie: string }, space: { slug: string }, host: string) {
  const ui = w.ui!;
  const page = await ui.page(who as any);
  await ui.editPage(page, space.slug, host);
  await page.locator('.cm-content').click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.press('Enter');

  return page;
}

/** Types /task at human speed and picks the command: the title dialog opens. Retries the typing when the menu loses the keystroke. */
export async function slashTask(page: Page) {
  const title = page.getByLabel('Task title');

  for (let attempt = 0; attempt < 3; attempt++) {
    await page.keyboard.type('/task', { delay: 80 });
    await page.getByText('Task page', { exact: true }).first().waitFor({ timeout: 15_000 });
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');

    if (await title.waitFor({ timeout: 5000 }).then(() => true, () => false)) return title;
    await page.keyboard.press('Shift+Home');
    await page.keyboard.press('Backspace');
  }

  return assert.fail('/task opened no title dialog');
}
