// Playwright helpers for the sign-in cases: a fresh context per case, screenshots
// into the run folder, and the visible text of the page.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { note } from '../theme/evidence.ts';
import type { Actor } from './world.ts';

export class BrowserGate {
  browser: Browser | undefined;
  private contexts = new Set<BrowserContext>();
  private shots = 0;
  constructor(readonly base: string, readonly folder: string) { fs.mkdirSync(path.join(folder, 'screens'), { recursive: true }); }
  async open() { this.browser = await chromium.launch({ headless: true }); }
  async close() { for (const c of this.contexts) await c.close().catch(() => undefined); await this.browser?.close(); }
  /** A fresh browser: language `lang`, optionally signed in with `actor`'s cookie. */
  async page(opts: { lang?: 'en' | 'de'; actor?: Actor; width?: number } = {}): Promise<Page> {
    assert.ok(this.browser, 'browser is open');
    const lang = opts.lang ?? 'en';
    // Its own client address for the server's per-address limit (the signin groups run with TRUST_PROXY=true).
    const address = `11.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
    const context = await this.browser.newContext({ locale: lang === 'de' ? 'de-DE' : 'en-US', colorScheme: 'light', viewport: { width: opts.width ?? 1280, height: 800 }, extraHTTPHeaders: { 'X-Forwarded-For': address } });
    this.contexts.add(context); context.on('close', () => this.contexts.delete(context));
    await context.addInitScript(`window.__name = (v) => v; try { localStorage.setItem('i18nextLng', '${lang}'); } catch {}`);

    if (opts.actor) await context.addCookies(opts.actor.cookie.split('; ').map((c) => ({ name: c.slice(0, c.indexOf('=')), value: c.slice(c.indexOf('=') + 1), url: this.base })));
    context.setDefaultTimeout(30_000); context.setDefaultNavigationTimeout(60_000);

    return context.newPage();
  }
  async shot(page: Page, name: string) {
    const file = `${String(++this.shots).padStart(3, '0')}-${name.replace(/[^a-z0-9-]+/gi, '-')}.png`;
    await page.screenshot({ path: path.join(this.folder, 'screens', file) }).catch(() => undefined);
    note(`screens/${file}`);
  }
  async goto(page: Page, route: string) {
    const response = await page.goto(new URL(route, this.base).href);
    assert.ok(response && response.status() < 400, `${route} answered ${response?.status()}`);
  }
}

/** The visible text of the body: what a user can read. */
export const visibleText = (page: Page) => page.locator('body').innerText();
