// Browser side of the gate: the real web app in headless Chromium.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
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
  async page(who: Person, viewport = { width: 1440, height: 900 }): Promise<Page> {
    assert.ok(this.browser, 'the browser is open');
    const context = await this.browser.newContext({ colorScheme: 'light', locale: 'en-US', viewport });
    this.contexts.add(context);
    // tsx compiles with keepNames: functions that Playwright serialises into the page call __name.
    await context.addInitScript('window.__name = window.__name || ((target) => target);');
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
    context.setDefaultTimeout(20_000);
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

  // ---- the access matrix page ------------------------------------------
  /** Opens Access as the admin does: the user menu, then Users (which lands on the People tab), then the Grid tab. Returns once the grid is shown. */
  async openMatrixFromMenu(page: Page): Promise<Locator> {
    await page.goto(new URL('/', this.stack.base).href);
    await page
      .getByRole('button', { name: /User menu/ })
      .first()
      .click();
    await page.getByRole('menuitem', { name: /^Users$/ }).click();
    await page.waitForURL(/\/admin\/access/);
    await page.getByRole('tab', { name: /^Grid/ }).click();
    await page.waitForURL(/[?&]tab=grid/);

    return this.grid(page);
  }
  async openMatrix(page: Page): Promise<Locator> {
    const response = await page.goto(new URL('/admin/access?tab=grid', this.stack.base).href);
    assert.ok(response && response.status() < 400, `the access page answers ${response?.status()}`);

    return this.grid(page);
  }
  async grid(page: Page): Promise<Locator> {
    const table = page.getByRole('grid').first();
    await table.waitFor();
    await table.locator('tbody tr').first().waitFor();

    return table;
  }
  /** Header texts of the grid, in column order (the first is the space column). */
  headers(table: Locator): Promise<string[]> {
    return table
      .locator('thead th')
      .allInnerTexts()
      .then((all) => all.map((t) => t.trim()));
  }
  /** The role control of the cell where the row of `space` meets the column whose header holds `column`. */
  async cell(table: Locator, space: string, column: string): Promise<Locator> {
    const heads = await this.headers(table);
    const index = heads.findIndex((h, i) => i > 0 && h.toLowerCase().includes(column.toLowerCase()));
    assert.ok(index > 0, `the grid has a column for "${column}" (columns: ${heads.join(' | ').slice(0, 300)})`);
    const row = table.locator('tbody tr').filter({ hasText: space }).first();
    assert.ok(await row.count(), `the grid has a row for the space "${space}"`);

    return row.locator('th, td').nth(index).locator('select');
  }
  /** The td that holds `control`, with what it shows besides the control. */
  async cellState(control: Locator) {
    return control.evaluate((select) => {
      const td = select.closest('td, th') as HTMLElement;
      const clone = td.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('select').forEach((s) => s.remove());

      return {
        value: (select as HTMLSelectElement).value,
        options: Array.from((select as HTMLSelectElement).options).map((o) => o.value),
        background: getComputedStyle(td).backgroundColor,
        note: (clone.textContent ?? '').trim(),
      };
    });
  }
}
