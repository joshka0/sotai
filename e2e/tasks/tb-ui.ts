// Steps of the task board gate (TB01-TB18, ADR 0018 Amendment 6): the New page dialog and the property types.
import assert from 'node:assert/strict';
import { type Locator, type Page } from '@playwright/test';
import { type Person, type World } from './client.ts';

export const TASK_BOARD_YAML_FILTER = ['file.inFolder("Tasks")', 'file.ext == "md"'];

/** The space home, with the New page dialog open. */
export async function openNewPage(w: World, page: Page, space: { slug: string }): Promise<Locator> {
  await page.goto(new URL(`/s/${encodeURIComponent(space.slug)}`, w.base).href);
  await clickBodyNewPage(page);
  const dialog = page.getByRole('dialog', { name: 'New page' });
  await dialog.waitFor();

  return dialog;
}

/** Opens the fold "Type and location" when it is closed and picks the kind. */
export async function pickKind(dialog: Locator, label: string) {
  const group = dialog.getByRole('radiogroup', { name: 'Type' });

  if (!(await group.isVisible())) await dialog.getByRole('button', { name: /^Type and location/ }).click();
  await group.getByRole('radio', { name: label, exact: true }).click();
}

/**
 * The sidebar's own New page button makes a page at once; the dialog's button is the second one, in the page body,
 * and it draws a moment after the sidebar's.
 */
export async function clickBodyNewPage(page: Page) {
  const buttons = page.getByRole('button', { name: 'New page', exact: true });
  await page.waitForFunction(() => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === 'New page').length >= 2, undefined, { timeout: 30_000 });
  await buttons.last().click();
}

export const nameField = (dialog: Locator) => dialog.getByLabel('Name', { exact: true });

/** The kind labels the dialog offers, left to right. */
export async function kindLabels(dialog: Locator): Promise<string[]> {
  const group = dialog.getByRole('radiogroup', { name: 'Type' });

  if (!(await group.isVisible())) await dialog.getByRole('button', { name: /^Type and location/ }).click();

  return group.getByRole('radio').allTextContents();
}

/** Creates a task board through the New page dialog, as `who` would, and returns the page it opens. */
export async function createTaskBoardInDialog(w: World, who: Person, space: { slug: string }, title?: string) {
  const page = await w.ui!.page(who);
  const dialog = await openNewPage(w, page, space);
  await pickKind(dialog, 'Task board');

  if (title !== undefined) await nameField(dialog).fill(title);
  await nameField(dialog).press('Enter');
  await page.waitForURL(/\/p\/[^/?#]+$/, { timeout: 30_000 });
  const id = decodeURIComponent(new URL(page.url()).pathname.split('/').at(-1)!);

  return { page, id };
}

/** The property types of the space as the API shows them to `who`. */
export async function propertyTypes(w: World, space: { slug: string }, who: { cookie: string }): Promise<Record<string, string>> {
  const body = w.ok(await w.setup(`/api/spaces/${space.slug}/property-types`, 'GET', undefined, { cookie: who.cookie }), 'read property types');
  assert.ok(body.types && typeof body.types === 'object', 'the answer has types');

  return body.types;
}

/** The paths of every stored page of a space. */
export async function allPaths(w: World, space: { slug: string }): Promise<string[]> {
  const { rows } = await w.pool.query('SELECT path FROM pages_index WHERE space_slug = $1 ORDER BY path', [space.slug]);

  return rows.map((r: { path: string }) => r.path);
}

/** Opens the Cmd+K switcher (the shortcut works once the app has mounted). */
export async function openSwitcher(page: Page): Promise<Locator> {
  await page.getByRole('main').waitFor();
  const dialog = page.getByRole('dialog');

  for (let attempt = 0; attempt < 4; attempt++) {
    await page.keyboard.press('Control+k');

    if (await dialog.first().waitFor({ timeout: 3000 }).then(() => true, () => false)) return dialog.first();
  }

  return assert.fail('Cmd+K opened no switcher');
}

/** The properties of a page that the user wrote: the id the server adds to every page is left out. */
export async function userProps(w: World, id: string, who: { cookie: string }): Promise<Record<string, unknown>> {
  const { id: _id, ...rest } = (await w.propsOk(id, { cookie: who.cookie })).properties as Record<string, unknown>;

  return rest;
}

export async function userFrontMatter(w: World, id: string): Promise<Record<string, unknown>> {
  const { id: _id, ...rest } = await w.frontMatter(id);

  return rest;
}

/** Every node of the space tree as the API lists it: kind, title and stored path. */
export async function treeNodes(w: World, space: { slug: string }, who: { cookie: string }): Promise<Array<{ kind: string; title: string; path: string }>> {
  const body = w.ok(await w.setup(`/api/spaces/${encodeURIComponent(space.slug)}/tree`, 'GET', undefined, { cookie: who.cookie }), 'read the tree');
  const out: Array<{ kind: string; title: string; path: string }> = [];
  const walk = (nodes: any[]) => { for (const n of nodes) { out.push({ kind: n.kind, title: n.title, path: n.path }); walk(n.children ?? []); } };

  walk(body.tree);

  return out;
}
