// Browser side of the gate: the real web app in headless Chromium.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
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
  /** Opens a page and its comments panel. */
  async panel(page: Page, slug: string, id: string) {
    const response = await page.goto(this.pageUrl(slug, id));
    assert.ok(response && response.status() < 400, `the page document answers ${response?.status()}`);
    const panel = page.getByLabel('Page comments');

    if (!(await panel.isVisible().catch(() => false))) {
      await page
        .getByRole('button', { name: /^Comments/ })
        .first()
        .click();
    }

    await panel.waitFor();

    return panel;
  }
  /** Opens a page in Reading mode with the comments panel closed; returns the rendered text surface. */
  async reading(page: Page, slug: string, id: string): Promise<Locator> {
    const response = await page.goto(this.pageUrl(slug, id));
    assert.ok(response && response.status() < 400, `the page document answers ${response?.status()}`);
    const surface = page.locator('.sotai-editor__reading');
    await surface.waitFor();
    // Users who can edit start in an editing mode: switch to Reading as a reader would.
    const toggle = page.getByRole('radiogroup', { name: 'Editor mode' }).getByRole('radio', { name: 'Reading', exact: true });

    if ((await toggle.count()) && !(await toggle.isChecked())) await toggle.click();

    // Settled Reading: the mode is chosen and the page session has synced (the surface is busy until then and
    // replaces its paragraphs when it syncs), then the text is on screen. Readers who cannot edit have no switch.
    if (await toggle.count()) await expect(toggle).toBeChecked();
    await expect(surface).toHaveAttribute('aria-busy', 'false');
    await surface.getByText('Finance needs').first().waitFor();

    return surface;
  }
  /** Selects `phrase` inside `inside` (the first element of `surface` whose text holds it) by dragging the mouse across its text. */
  async select(page: Page, surface: Locator, selector: string, phrase: string, occurrenceInElement = 0) {
    const box = await surface
      .locator(selector)
      .filter({ hasText: phrase })
      .first()
      .evaluate(
        (element, args) => {
          const [wanted, nth] = args as [string, number];
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          const nodes: Text[] = [];

          for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
          const full = nodes.map((n) => n.data).join('');
          let from = -1;

          for (let i = 0; i <= nth; i++) from = full.indexOf(wanted, from + 1);

          if (from < 0) return null;

          const locate = (offset: number) => {
            let seen = 0;

            for (const n of nodes) {
              if (offset <= seen + n.data.length) return { node: n, offset: offset - seen };
              seen += n.data.length;
            }

            return null;
          };

          const a = locate(from);
          const b = locate(from + wanted.length);

          if (!a || !b) return null;
          (element as HTMLElement).scrollIntoView({ block: 'center' });
          const range = document.createRange();
          range.setStart(a.node, a.offset);
          range.setEnd(b.node, b.offset);
          const rects = [...range.getClientRects()];
          const first = rects[0];
          const last = rects.at(-1);

          if (!first || !last)
            return {
              noRects: `element connected=${element.isConnected}, first text node connected=${a.node.isConnected}, element box=${JSON.stringify(element.getBoundingClientRect())}`,
            };

          return { x1: first.left + 0.5, y1: first.top + first.height / 2, x2: last.right - 0.5, y2: last.top + last.height / 2 };
        },
        [phrase, occurrenceInElement],
      );

    assert.ok(box, `"${phrase}" is in an element matching ${selector}`);
    assert.ok(!('noRects' in box), `harness: "${phrase}" has no layout rectangles: ${'noRects' in box ? box.noRects : ''}`);
    await page.mouse.move(box.x1, box.y1);
    await page.mouse.down();
    await page.mouse.move((box.x1 + box.x2) / 2, box.y2, { steps: 6 });
    await page.mouse.move(box.x2, box.y2, { steps: 6 });
    await page.mouse.up();
    const selected = await page.evaluate(() => window.getSelection()?.toString() ?? '');
    assert.equal(selected.trim(), phrase, 'harness: the mouse drag selected exactly the phrase');
  }
  /** F09: after the text of two threads is gone, the panel lists them under "Detached from the text" with their quotes. */
  async detachedShowsQuote(who: Person, id: string, slug: string, quotes: string[]) {
    const page = await this.page(who);
    const panel = await this.panel(page, slug, id);
    await panel.getByText('Detached from the text').waitFor();

    for (const quote of quotes) await panel.getByText(quote).first().waitFor();
    await this.shot(page, 'f09-detached');
  }
}
