// Editor steps of the task board cases: Reading mode, the mode switch, and a real paste.
import assert from 'node:assert/strict';
import { type Locator, type Page } from '@playwright/test';
import { type Person, type World } from './client.ts';

export const modeRadio = (page: Page, name: 'Reading' | 'Live edit' | 'Source') => page.getByRole('radiogroup', { name: 'Editor mode' }).getByRole('radio', { name, exact: true });

/** A page open in Reading, settled: the surface has synced and shows the text. An editor is switched to Reading as a reader would. */
export async function openReading(w: World, who: Person, space: { slug: string }, id: string): Promise<Page> {
  const page = await w.ui!.page(who);
  const response = await page.goto(w.ui!.pageUrl(space.slug, id));
  assert.ok(response && response.status() < 400, `the page answers ${response?.status()}`);
  const surface = page.locator('.sotai-editor__reading');
  await surface.waitFor({ timeout: 30_000 }).catch(() => undefined);
  const toggle = modeRadio(page, 'Reading');

  if (await toggle.count()) {
    if (!(await toggle.isChecked())) await toggle.click();
    await surface.waitFor();
  }

  await page.waitForFunction(() => document.querySelector('.sotai-editor__reading')?.getAttribute('aria-busy') === 'false', undefined, { timeout: 30_000 });

  return page;
}

/** A page open in the given editing mode with the editor ready. */
export async function openEditing(w: World, who: Person, space: { slug: string }, id: string, mode: 'Live edit' | 'Source'): Promise<Page> {
  const page = await w.ui!.page(who);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: w.base });
  const response = await page.goto(w.ui!.pageUrl(space.slug, id));
  assert.ok(response && response.status() < 400, `the page answers ${response?.status()}`);
  await modeRadio(page, mode).click();
  await page.locator('.cm-content').waitFor({ timeout: 30_000 });

  return page;
}

/** The lines of the editor document as drawn. */
export const lines = (page: Page): Promise<string[]> => page.locator('.cm-content .cm-line').allTextContents();

/** Puts `text` on the clipboard and pastes it into the focused editor with the paste shortcut. */
export async function pasteText(page: Page, target: Locator, text: string) {
  await target.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.evaluate((value) => navigator.clipboard.writeText(value), text);
  await page.keyboard.press('ControlOrMeta+v');
}
