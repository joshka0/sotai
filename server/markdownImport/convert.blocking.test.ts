/**
 * R01: converting one large Markdown page must not hold the event loop for the
 * whole parse, and the job deadline must stop it between parse steps. A GFM
 * table is the slowest construct of the parser (server/markdownAst.ts).
 */
import { describe, expect, it } from 'vitest';
import { planPage } from './convert.js';
import type { ManifestEntry } from './manifest.js';
import { SourceIndex } from './resolve.js';

function bigTable(rows: number): ManifestEntry {
  const body = `# Table\n\n| a | b |\n|---|---|\n${Array.from({ length: rows }, (_, i) => `| cell ${i} | [x](y${i}.md) |`).join('\n')}\n`;

  return { path: 'table.md', bytes: Buffer.from(body), role: 'page' };
}

describe('Markdown import conversion of a large page', () => {
  it('lets other work run while it converts, and stops at the deadline', async () => {
    const entry = bigTable(3000);
    const index = new SourceIndex([entry]);

    let ticks = 0;
    const timer = setInterval(() => { ticks++; }, 0);

    try {
      const plan = await planPage(entry, index, new AbortController().signal);
      expect(plan.title).toBe('Table');
    } finally {
      clearInterval(timer);
    }

    expect(ticks).toBeGreaterThan(0);

    const expired = new AbortController();
    expired.abort(new Error('deadline'));
    await expect(Promise.resolve().then(() => planPage(entry, index, expired.signal))).rejects.toThrow('deadline');
  }, 60_000);

  it('never holds the event loop on one indivisible parse step, and stops it at the deadline (F02)', async () => {
    // One paragraph on one line: no line-based cut exists inside it.
    const body = `# Links\n\n${Array.from({ length: 50_000 }, (_, i) => `[l${i}](p${i}.md)`).join(' ')}\n`;
    const entry: ManifestEntry = { path: 'links.md', bytes: Buffer.from(body), role: 'page' };
    const index = new SourceIndex([entry]);

    let last = performance.now(), longest = 0;
    const timer = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 5);
    const started = performance.now();

    try {
      await planPage(entry, index, new AbortController().signal);
    } finally {
      clearInterval(timer);
    }

    const parseMs = performance.now() - started;
    expect(longest).toBeLessThan(Math.max(400, parseMs / 4));

    const deadline = new AbortController();
    const stopped = performance.now();
    setTimeout(() => deadline.abort(new Error('deadline')), 50);
    await expect(Promise.resolve().then(() => planPage(entry, index, deadline.signal))).rejects.toThrow('deadline');
    expect(performance.now() - stopped).toBeLessThan(Math.max(1000, parseMs / 2));
  }, 120_000);
});
