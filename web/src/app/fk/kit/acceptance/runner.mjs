// Shared runner of the kit browser acceptance script: one browser, one named check per contract item, one report.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

export const fail = message => { throw new Error(message); };

export const equal = (actual, expected, what) => { if (JSON.stringify(actual) !== JSON.stringify(expected)) fail(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`); };

export const settle = page => page.waitForTimeout(250);

export const readout = (page, name) => page.locator(`output[data-readout="${name}"]`).innerText();

export const part = (page, name) => page.locator(`[data-part="${name}"]`);

export const activeIn = (page, selector) => page.evaluate(s => !!document.activeElement?.closest(s), selector);

export const waitReady = page => page.locator('[data-part=primary]').waitFor({ timeout: 90000 });

export const HARNESS = '/kit-acceptance.html';

export const TRASH = '/kit-proof-trash.html';

/** Starts the browser. Returns the `check` function and `finish`, which writes the report and exits. */
export async function start(baseUrl, out) {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const results = [];

  /** `prepare(page)` runs before the page loads (init scripts). */
  async function check(id, path, run, viewport = { width: 1280, height: 800 }, prepare = async () => {}) {
    if (process.env.ONLY && !new RegExp(process.env.ONLY).test(id)) return;
    const started = Date.now(); let page;

    try {
      page = await (await browser.newContext({ viewport })).newPage();
      await prepare(page);
      await page.goto(`${baseUrl}${path}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.locator('#foldkit-mount > *, body > *:not(script)').first().waitFor({ timeout: 90000 });
      await run(page);
      results.push({ id, status: 'PASS', ms: Date.now() - started });
    } catch (error) {
      const shot = `${out}/${id.replace(/[^A-Za-z0-9]+/g, '-')}.png`;
      await page?.screenshot({ path: shot }).catch(() => {});
      results.push({ id, status: 'FAIL', message: String(error.message).split('\n').slice(0, 6).join('\n'), screenshot: shot, ms: Date.now() - started });
    } finally { await page?.context().close(); }
  }

  async function finish() {
    await browser.close();
    writeFileSync(`${out}/report.json`, JSON.stringify(results, null, 2));

    for (const r of results) console.log(`${r.status}  ${r.id}${r.status === 'FAIL' ? `\n      ${r.message.replace(/\n/g, '\n      ')}` : ''}`);
    const failed = results.filter(r => r.status === 'FAIL').length;
    console.log(`\n${results.length - failed} passed, ${failed} failed. Report: ${out}/report.json`);
    process.exit(failed === 0 ? 0 : 1);
  }

  return { check, finish };
}
