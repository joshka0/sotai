// Browser side of the gate: the real web app in headless Chromium.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { type Person } from './client.ts';
import { type Stack } from './stack.ts';

export class UI {
  browser: Browser | undefined;
  private contexts = new Set<BrowserContext>();
  shots: string[] = [];
  private pages: Page[] = [];
  constructor(
    readonly stack: Stack,
    readonly folder: string,
  ) {
    fs.mkdirSync(path.join(folder, 'screens'), { recursive: true });
  }
  async open() {
    this.browser = await chromium.launch({ headless: true });
  }
  /** Closes the browser contexts of the case that just ended. */
  async reset() {
    for (const c of this.contexts) await c.close().catch(() => undefined);
    this.contexts.clear();
    this.pages = [];
  }
  async close() {
    await this.reset();
    await this.browser?.close();
  }
  async page(who: Person): Promise<Page> {
    assert.ok(this.browser, 'the browser is open');
    const context = await this.browser.newContext({ colorScheme: 'light', locale: 'en-US', viewport: { width: 1440, height: 900 } });
    this.contexts.add(context);
    await context.addInitScript(() => {
      try {
        localStorage.setItem('i18nextLng', 'en');
      } catch {
        /* storage unavailable */
      }
    });
    await context.addCookies(
      who.cookie.split('; ').map((c) => {
        const i = c.indexOf('=');

        return { name: c.slice(0, i), value: c.slice(i + 1), url: this.stack.base };
      }),
    );
    context.setDefaultTimeout(15_000);
    const page = await context.newPage();
    this.pages.push(page);

    return page;
  }
  /** Screenshots of every page the failed case opened. */
  async failureShots(id: string) {
    for (const [i, page] of this.pages.entries()) await this.shot(page, `${id}-failed-${i + 1}`);
  }
  async shot(page: Page, name: string) {
    const file = `screens/${String(this.shots.length + 1).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: path.join(this.folder, file) }).catch(() => undefined);
    this.shots.push(file);
  }
  pageUrl(slug: string, id: string) {
    return new URL(`/s/${encodeURIComponent(slug)}/p/${id}`, this.stack.base).href;
  }
  /** Opens a base page and waits until its board has drawn its columns. */
  async board(page: Page, slug: string, id: string) {
    const response = await page.goto(this.pageUrl(slug, id));
    assert.ok(response && response.status() < 400, `the base page answers ${response?.status()}`);
    await page.locator('[data-board-column]').first().waitFor({ timeout: 30_000 });
  }
  /** What the board shows now: the columns left to right, with the page ids of their cards, top to bottom. */
  async columns(page: Page): Promise<Array<{ label: string; ids: string[]; count: string }>> {
    return page.locator('[data-board-column]').evaluateAll((sections) =>
      sections.map((s) => ({
        label: s.getAttribute('data-board-column') ?? '',
        ids: [...s.querySelectorAll('[data-board-card]')].map((c) => c.getAttribute('data-board-card') ?? ''),
        count: s.querySelector('header span:last-child')?.textContent ?? '',
      })),
    );
  }
  /** A real mouse drag of a card onto a column: press, move in steps, release. `fromColumn` names the column to take a card from when the card is in several. */
  async drag(page: Page, cardId: string, column: string | number, fromColumn?: string | number) {
    // A column is named by its label, or by its position when several columns share a label (`1` and "1").
    const columnAt = (c: string | number) => (typeof c === 'number' ? page.locator('[data-board-column]').nth(c) : page.locator(`[data-board-column="${c}"]`));
    const card = (fromColumn === undefined ? page : columnAt(fromColumn)).locator(`[data-board-card="${cardId}"]`);
    const target = columnAt(column);
    const from = await card.boundingBox();
    const to = await target.boundingBox();
    assert.ok(from && to, `card ${cardId} and column ${column} are on screen`);
    await page.mouse.move(from.x + from.width - 10, from.y + 8);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width - 4, from.y + 18, { steps: 4 });
    await page.mouse.move(to.x + to.width / 2, to.y + 50, { steps: 14 });
    await page.mouse.up();
  }
  /** A page of the doc kind in Live edit mode, with its properties panel open. */
  async editPage(page: Page, slug: string, id: string) {
    const response = await page.goto(this.pageUrl(slug, id));
    assert.ok(response && response.status() < 400, `the page document answers ${response?.status()}`);
    await page.getByText('Live edit', { exact: true }).click();
    const add = page.getByRole('button', { name: 'Add property' });

    if (!(await add.isVisible().catch(() => false))) await page.getByRole('button', { name: /^Properties/ }).click();
    await add.waitFor();
    await page.locator('.cm-content').waitFor();
  }
}
