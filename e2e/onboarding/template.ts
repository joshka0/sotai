// First run: the starter template, a double click and a reload during the request.

import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Page, Locator } from '@playwright/test';
import { tree, flatten } from './api.ts';
import { note, save } from '../theme/evidence.ts';
import { Gate, startScreen, choose } from './gate.ts';

export function templateAndRequests(g: Gate) {
  const { http, browser, stack, c, s, u } = g;
  // ---- First run, template ----
  g.phase('template', async () => { await g.fresh('template'); g.admin = await http.firstAdmin(); });
  g.test('A4', 'use a template shows and creates exactly the starter template', () => g.withPage(g.admin, async page => {
    await browser.goto(page, '/'); await choose(page, 'Use a template');
    const items = await page.getByTestId('template-preview').locator('li').allInnerTexts(); note(`preview: ${JSON.stringify(items)}`);
    const expected = ['Home', 'How we work', 'Runbooks', 'Meeting notes'];
    assert.equal(items.length, 4, 'the preview must list the four template items');

    for (const name of expected) assert.equal(items.filter(i => i.includes(name)).length, 1, `the preview does not show ${name}`);
    assert.equal((await g.counts()).spaces, 0, 'the template created content before the admin confirmed');
    await page.getByRole('button', { name: 'Create space', exact: true }).click();
    const slug = await browser.onSpaceHome(page);
    const after = await g.counts(); assert.equal(after.spaces, 1, 'the template must create exactly one space');
    const nodes = flatten(await tree(g.admin, slug)); const templates = z.object({ templates: z.array(z.object({ title: z.string() }).passthrough()) }).parse(await g.admin.json(`/api/spaces/${slug}/templates`)).templates;
    save(c.folder, 'A4-created.json', { nodes, templates });
    // The tree API returns the space itself as a structural root folder (path ""); it is not template content.
    const content = nodes.filter(n => (n.path ?? '') !== '' && !(n.path ?? '').startsWith('_templates')).map(n => ({ title: n.title ?? '', kind: n.kind ?? '', path: n.path ?? '' }));
    const root = content.filter(n => /^(?:index|README)\.md$/i.test(n.path) || n.title === 'Home');
    assert.equal(root.length, 1, 'the space has no single home page');
    const rest = content.filter(n => !root.includes(n)).map(n => n.title).sort();
    assert.deepEqual(rest, ['How we work', 'Runbooks'], 'the space content differs from the template declaration');
    assert.equal(content.find(n => n.title === 'Runbooks')?.kind, 'folder', 'Runbooks must be a folder');
    assert.deepEqual(templates.map(t => t.title), ['Meeting notes'], 'the page templates differ from the declaration');
  }));

  // ---- First run, double requests ----
  async function blank(page: Page, click: (button: Locator) => Promise<void>) {
    await browser.goto(page, '/'); await choose(page, 'Start blank');
    await page.getByRole('textbox', { name: 'Space name', exact: true }).fill('Gate double space');
    await click(page.getByRole('button', { name: 'Create space', exact: true }));
  }

  g.phase('double click', async () => { await g.fresh('double-click'); g.admin = await http.firstAdmin(); });
  g.test('A7', 'a double click on Create space makes one space', () => g.withPage(g.admin, async page => {
    await blank(page, b => b.dblclick()); await page.waitForTimeout(4000);
    const after = await g.counts(); note(JSON.stringify(after)); assert.equal(after.spaces, 1, 'a double click created two spaces or none');
  }));
  g.phase('reload during request', async () => { await g.fresh('reload-during-request'); g.admin = await http.firstAdmin(); });
  g.test('A7', 'a reload while the space is being created leaves one space', () => g.withPage(g.admin, async page => {
    let sent = false;
    await page.route('**/api/spaces', async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      sent = true; const response = await route.fetch(); await page.waitForTimeout(2500).catch(() => undefined); await route.fulfill({ response }).catch(() => undefined);
    });
    await blank(page, b => b.click());

    for (let i = 0; i < 50 && !sent; i++) await page.waitForTimeout(100);
    assert.ok(sent, 'Create space sent no request');
    await page.reload(); await page.unroute('**/api/spaces'); await page.waitForTimeout(3000);

    if (await startScreen(page).count()) { note('the start screen is back after the reload; the admin creates again'); await blank(page, b => b.click()); await page.waitForTimeout(3000); }

    const after = await g.counts(); note(JSON.stringify(after)); assert.equal(after.spaces, 1, 'a reload during the request ended with two spaces or none');
  }));

}
