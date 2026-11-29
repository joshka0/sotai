/**
 * G02: no parse of an imported page holds the event loop, at planning or at
 * commit (search text with an OFM comment, and link metadata). One long line
 * of external links is kept as written, so the commit-time parse sees it
 * whole. Real PG, the worker called directly.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../../shared/contracts.js';

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { sweepIndex } = await import('../testWait.js');

const { query } = await import('../db/pool.js');

const { getStoredJob, insertJob, newJob } = await import('../importJobs.js');

const { buildManifest } = await import('./manifest.js');

const { runMarkdownImport } = await import('./job.js');

describe('the parses of a Markdown import', () => {
  let teardown: () => Promise<void>;
  let importer: User;
  let space: string;

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    importer = await fixture.createUser({ email: `import-parse-${Date.now()}@test.local`, name: 'Importer', isAdmin: false });
    space = (await fixture.createSpace(`Import parse ${Date.now()}`, importer.id)).slug;
    await fixture.setMembership(space, importer.id, 'admin');
  }, 30_000);
  afterAll(async () => {
    await deleteTestSpace(space).catch(() => {});
    await teardown();
  });

  it('never hold the event loop, including the commit-time index parse', async () => {
    const links = Array.from({ length: 28_000 }, (_, i) => `[l${i}](https://example.com/${i})`).join(' ');
    const body = `# Links\n\n%%a comment%% ${links}\n`;
    const job = newJob(randomUUID(), 'markdown', space);
    await insertJob(job, importer.id);
    const caller = { userId: importer.id, kind: 'session' as const, credentialId: 'job-test', reauthenticate: async () => ({ user: importer, kind: 'session' as const, credentialId: 'job-test' }) };

    let last = performance.now(), longest = 0;
    const timer = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 5);
    const started = performance.now();

    try {
      await runMarkdownImport(job.id, caller, { space, targetPath: '', name: `Import ${randomUUID().slice(0, 8)}` }, buildManifest([{ path: 'links.md', bytes: Buffer.from(body) }]));
      // ADR 0025: the index runs after the commit, and a page this large finishes in the sweeper's run.
      await sweepIndex();
    } finally {
      clearInterval(timer);
    }

    const total = performance.now() - started;
    const stored = (await getStoredJob(job.id))!;
    expect([stored.status, stored.error, stored.report.failed]).toEqual(['done', null, []]);
    const [page] = stored.report.imported;
    const indexed = await query<{ plain: boolean; links: number }>("SELECT position('a comment' in plain_text) = 0 AS plain, (SELECT count(*)::int FROM page_links WHERE source_page_id = $1) AS links FROM pages_index WHERE id = $1", [page.id]);
    expect(indexed).toEqual([{ plain: true, links: 28_000 }]);
    expect(longest).toBeLessThan(Math.max(400, total / 6));
  }, 300_000);
});
