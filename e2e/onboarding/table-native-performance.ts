// Real-browser cases for speed and the bundle (GR-72 to GR-74), on 10,000 rows and 20 columns. Numbers go to the evidence with the load average.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { expect as check, type CDPSession } from '@playwright/test';
import { note, save } from '../theme/evidence.ts';
import { Gate } from './gate.ts';
import { ROOT } from './stack.ts';
import { type Fixture, begin, open, reveal, scroller, session, settled, storedAt } from './table-native-fixture.ts';

/**
 * The contract is 16 ms of script per key move or scroll frame on an idle gate machine. The gate also runs next to Docker, a build and other agents,
 * so the hard bound here is 50 ms on the median: three times the budget still fails any work that grows with the 10,000 rows (rendering them all,
 * or rebuilding the window from scratch, costs hundreds of milliseconds), and the exact numbers are kept in the evidence to judge against 16 ms.
 */
const LOOSE_MEDIAN_MS = 50;

const script = async (client: CDPSession) =>
  (await client.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'ScriptDuration')!.value * 1000;

const stats = (samples: number[]) => {
  const sorted = [...samples].sort((a, b) => a - b);

  return { n: sorted.length, median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.floor(sorted.length * 0.95)], max: sorted[sorted.length - 1] };
};

const machine = () => ({ loadavg: os.loadavg().map((n) => Math.round(n * 100) / 100), cpus: os.cpus().length });

export function nativeTablePerformance(g: Gate, fixture: () => Fixture) {
  g.test('A5', 'GR-72 on 10,000 rows and 20 columns a key move and a scroll frame cost little script time', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.big);
      const client = await page.context().newCDPSession(page);
      await client.send('Performance.enable');
      await (await reveal(page, 30, 3)).click();
      await settled(page);
      const keys: number[] = [];
      const frames: number[] = [];

      for (let n = 0; n < 45; n += 1) {
        const before = await script(client);
        await page.keyboard.press(n % 2 === 0 ? 'ArrowDown' : 'ArrowUp');
        await settled(page);
        keys.push((await script(client)) - before);
      }

      for (let n = 0; n < 45; n += 1) {
        const before = await script(client);
        await scroller(page).evaluate((el) => {
          el.scrollTop += 96;
        });
        await settled(page);
        frames.push((await script(client)) - before);
      }

      const result = { key: stats(keys.slice(5)), scroll: stats(frames.slice(5)), ...machine(), budgetMs: 16, looseMedianMs: LOOSE_MEDIAN_MS };
      save(g.c.folder, 'native-table-performance.json', { ...result, keysMs: keys, framesMs: frames });
      note(
        `key move script ms: median ${result.key.median.toFixed(1)}, p95 ${result.key.p95.toFixed(1)}, max ${result.key.max.toFixed(1)}; scroll frame: median ${result.scroll.median.toFixed(1)}, p95 ${result.scroll.p95.toFixed(1)}, max ${result.scroll.max.toFixed(1)}; load ${result.loadavg.join('/')} on ${result.cpus} cpus; within 16 ms: ${result.key.median <= 16 && result.scroll.median <= 16}`,
      );
      assert.ok(result.key.median <= LOOSE_MEDIAN_MS, `median key move ${result.key.median.toFixed(1)} ms of script`);
      assert.ok(result.scroll.median <= LOOSE_MEDIAN_MS, `median scroll frame ${result.scroll.median.toFixed(1)} ms of script`);
    }),
  );

  g.test('A5', 'GR-73 an edit commit on 10,000 rows touches only the rows that changed', async () =>
    session(g, g.admin, async (page) => {
      const fx = fixture();
      await open(g, page, fx, fx.big);
      const client = await page.context().newCDPSession(page);
      await client.send('Performance.enable');
      await page.evaluate(() => {
        const touched = new Map<string, number>();
        (window as unknown as { gateTouched: Map<string, number> }).gateTouched = touched;

        const key = (node: Node | null) =>
          (node instanceof Element ? node : node?.parentElement)?.closest('[role="row"]')?.getAttribute('aria-rowindex') ?? 'outside rows';

        new MutationObserver((records) => {
          for (const record of records) {
            const nodes = [...record.addedNodes, ...record.removedNodes].filter(
              (node): node is Element => node instanceof Element && node.getAttribute('role') === 'row',
            );

            for (const name of nodes.length > 0 ? nodes.map((node) => node.getAttribute('aria-rowindex') ?? 'row') : [key(record.target)])
              touched.set(name, (touched.get(name) ?? 0) + 1);
          }
        }).observe(document.querySelector('[data-grid-scroller]')!, { subtree: true, childList: true, attributes: true, characterData: true });
      });
      await (await reveal(page, 30, 0)).click();
      await settled(page);
      await begin(page);
      await page.keyboard.insertText('Edited once');
      await page.evaluate(() => {
        (window as unknown as { gateTouched: Map<string, number> }).gateTouched.clear();
      });
      const before = await script(client);
      await page.keyboard.press('Enter');
      await check.poll(() => storedAt(g.admin, fx.big, 30, 'name'), { timeout: 20_000 }).toBe('Edited once');
      await page.waitForTimeout(1200);
      const commitMs = (await script(client)) - before;
      const touched = await page.evaluate(() => [...(window as unknown as { gateTouched: Map<string, number> }).gateTouched.keys()]);
      const rendered = await page.getByRole('row').count();
      note(`commit script ms: ${commitMs.toFixed(1)} (load ${machine().loadavg.join('/')}); rows touched: ${touched.join(', ')} of ${rendered}`);
      save(g.c.folder, 'native-table-commit.json', { commitMs, touched, rendered, ...machine() });
      // Row 30 (aria-rowindex 32) loses its editor and row 31 (33) becomes the active cell: those two may change, no other row.
      assert.deepEqual(
        touched.filter((name) => !['32', '33', 'outside rows'].includes(name)),
        [],
        'a row that did not change was rewritten',
      );
    }),
  );

  g.test('A5', 'GR-74/TP-164/TP-207 the table route loads no datasheet-grid code, and the production build holds none', async () => {
    const fx = fixture();
    const dist = path.join(ROOT, 'web/dist');
    const base = new URL(g.stack.base).origin;
    const marker = /\bdsg-[a-z]|react-datasheet-grid/;
    const built = (fs.readdirSync(dist, { recursive: true }) as string[]).filter((name) => /\.(js|css|html)$/.test(name));
    assert.ok(built.length > 0, 'the build output is not where the gate looks');
    assert.deepEqual(
      built.filter((name) => marker.test(fs.readFileSync(path.join(dist, name), 'utf8'))),
      [],
      'the build output holds datasheet-grid code or classes',
    );
    await session(g, g.admin, async (page) => {
      const loaded: string[] = [];
      const reads: Promise<void>[] = [];
      page.on('response', (response) => {
        const url = new URL(response.url());

        if (url.origin === base && /\.(js|css)$/.test(url.pathname))
          reads.push(
            response.text().then(
              (text) => {
                if (marker.test(text)) loaded.push(url.pathname);
              },
              () => undefined,
            ),
          );
      });
      await open(g, page, fx, fx.frozen);
      await page.waitForTimeout(1500);
      await Promise.all(reads);
      assert.deepEqual(loaded, [], 'the table route loaded a file with datasheet-grid code');
      assert.equal(await page.locator('[class*="dsg-"]').count(), 0, 'a datasheet-grid element is on the page');
    });
  });
}
