import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { Actor } from './api.ts';
import { Stack } from './stack.ts';
import { note, save } from '../theme/evidence.ts';

export type Mode = 'light' | 'dark';

export const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } } as const;

export type Viewport = keyof typeof VIEWPORTS;

const axeSource = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

export class BrowserGate {
  browser: Browser | undefined;
  private contexts = new Set<BrowserContext>();
  shots = 0;
  constructor(
    readonly stack: Stack,
    readonly folder: string,
  ) {}
  async open() {
    this.browser = await chromium.launch({ headless: true });
  }
  async context(actor: Actor | null, mode: Mode = 'light', viewport: Viewport = 'desktop') {
    assert.ok(this.browser, 'browser is open');
    // No theme is planted: the account's own default must show (I7).
    const context = await this.browser.newContext({ colorScheme: mode, locale: 'en-US', viewport: VIEWPORTS[viewport] });
    this.contexts.add(context);
    context.on('close', () => this.contexts.delete(context));
    await context.addInitScript('window.__name = (value) => value');
    await context.addInitScript(() => {
      try {
        localStorage.setItem('i18nextLng', 'en');
      } catch {
        /* storage unavailable */
      }
    });

    if (actor)
      await context.addCookies(
        actor.cookie.split('; ').map((c) => {
          const i = c.indexOf('=');

          return { name: c.slice(0, i), value: c.slice(i + 1), url: this.stack.base };
        }),
      );
    context.setDefaultTimeout(8000);
    context.setDefaultNavigationTimeout(30_000);

    return context;
  }
  async page(actor: Actor | null, mode: Mode = 'light', viewport: Viewport = 'desktop') {
    return (await this.context(actor, mode, viewport)).newPage();
  }
  url(route: string) {
    return new URL(route, this.stack.base).href;
  }
  async goto(page: Page, route: string) {
    const response = await page.goto(this.url(route));
    assert.ok(response && response.status() < 400, `${route} document returned ${response?.status()}`);
    await page.waitForLoadState('networkidle').catch(() => undefined);
  }
  async shot(page: Page, name: string) {
    const file = `${String(++this.shots).padStart(3, '0')}-${name.replace(/[^a-z0-9-]+/gi, '-')}.png`;
    await page.screenshot({ path: path.join(this.folder, 'screens', file), fullPage: false }).catch(() => undefined);
    note(`screens/${file}`);
  }
  /** The browser lands on a space home: `/s/<slug>` with a main landmark and its heading. */
  async onSpaceHome(page: Page, slug?: string) {
    await page.waitForURL((url) => /^\/s\/[^/]+\/?$/.test(url.pathname), { timeout: 15_000 });
    const landed = decodeURIComponent(new URL(page.url()).pathname.split('/')[2]);

    if (slug) assert.equal(landed, slug, `landed on ${landed}, expected ${slug}`);
    await page.getByRole('main').getByRole('heading', { level: 1 }).first().waitFor();

    return landed;
  }
  async axe(page: Page, name: string) {
    await page.addScriptTag({ content: axeSource });

    const result = await page.evaluate(async () => {
      const axe = (
        window as unknown as {
          axe: { run: (c: Document, o: object) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[] }[] }[] }> };
        }
      ).axe;

      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }, resultTypes: ['violations'] });

      return r.violations.map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.slice(0, 5).map((n) => n.target.join(' ')) }));
    });

    save(this.folder, `axe-${name}.json`, result);

    return result;
  }
  /** X4: no sideways page scroll, and no control cut off by the viewport or by its own box. */
  async layout(page: Page, name: string) {
    const issues = await page.evaluate(() => {
      const out: string[] = [];
      const width = document.documentElement.clientWidth;

      if (document.documentElement.scrollWidth > width + 1) out.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${width}`);

      for (const el of document.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, [role="radio"], [role="button"], [role="menuitem"]')) {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);

        if (!r.width || !r.height || style.visibility === 'hidden' || el.closest('[aria-hidden="true"], [inert]')) continue;

        // A control wholly outside the viewport is an off-canvas drawer, not a clipped control.
        if (r.right <= 0 || r.left >= width) continue;
        const label = (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40);

        if (r.left < -1 || r.right > width + 1) out.push(`${label}: outside the viewport (${Math.round(r.left)}..${Math.round(r.right)})`);

        if (
          el.scrollWidth > el.clientWidth + 2 &&
          style.overflowX !== 'visible' &&
          !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)
        )
          out.push(`${label}: content clipped (${el.scrollWidth} > ${el.clientWidth})`);
      }

      return out;
    });

    save(this.folder, `layout-${name}.json`, issues);

    return issues;
  }
  /** X2: focus is on the heading of the screen that just changed. */
  async focusOnHeading(page: Page) {
    await page
      .waitForFunction(
        () => {
          const el = document.activeElement;

          return !!el && /^H[1-6]$/.test(el.tagName);
        },
        undefined,
        { timeout: 4000 },
      )
      .catch(() => undefined);

    return page.evaluate(() => {
      const el = document.activeElement;

      return el ? `${el.tagName}:${(el.textContent ?? '').trim().slice(0, 80)}` : 'none';
    });
  }
  /** OIDC first sign-in in the browser, through the sign-in screen. */
  async oidc(page: Page) {
    await this.goto(page, '/');
    const callback = page.waitForResponse((r) => r.url().startsWith(`${this.stack.base}/api/auth/callback/`), { timeout: 20_000 });
    await page.getByRole('button', { name: 'Sign in with Microsoft', exact: true }).click();
    note(`OIDC callback: ${(await callback).status()}`);
    await page.waitForURL((url) => url.origin === this.stack.base && !url.pathname.startsWith('/api/'), { timeout: 20_000 });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    const cookies = await page.context().cookies(this.stack.base);

    return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  }
  async closeAll() {
    for (const c of [...this.contexts]) await c.close().catch(() => undefined);
  }
  async close() {
    await this.closeAll();
    await this.browser?.close();
    this.browser = undefined;
  }
}

/** Visible text of the elements a gate check reads, for evidence. */
export async function visibleText(page: Page, selector = 'body') {
  return (
    await page
      .locator(selector)
      .first()
      .innerText()
      .catch(() => '')
  ).slice(0, 2000);
}
