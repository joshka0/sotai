// First run: Confluence import with its report (clean, partial, refused) and a fixture control.

import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Page } from '@playwright/test';
import { adminSpaces, tree } from './api.ts';
import { CONFLUENCE_PAGES, CONFLUENCE_TOKEN } from './mocks.ts';
import { note, save } from '../theme/evidence.ts';
import { Gate, choose } from './gate.ts';
import { importReportAcceptance } from './import-report-acceptance.ts';

export function importReport(g: Gate) {
  const { http, browser, stack, c, s, u } = g;

  // ---- First run, Confluence import (clean, partial, refused) ----
  type Report = { imported: { id: string; title: string; url: string }[]; skipped: { title: string; reason: string }[]; failed: { title: string; reason: string }[] };

  const reportSchema = z.object({ imported: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })), skipped: z.array(z.object({ title: z.string(), reason: z.string() })), failed: z.array(z.object({ title: z.string(), reason: z.string() })) });

  async function runImport(page: Page, root: string) {
    const before = c.confluence.seen.authorized;
    await browser.goto(page, '/'); await choose(page, 'Import from Confluence');
    await page.getByRole('textbox', { name: 'Confluence page URL', exact: true }).fill(c.confluence.url(root));
    await page.getByRole('textbox', { name: 'Personal access token', exact: true }).fill(CONFLUENCE_TOKEN);
    await page.getByRole('button', { name: 'Start import', exact: true }).click();
    await page.waitForURL(url => /^\/import\/[^/]+$/.test(url.pathname), { timeout: 90_000 });
    const job = new URL(page.url()).pathname.split('/')[2];
    note(`confluence requests with the token: ${c.confluence.seen.authorized - before}`);
    assert.ok(c.confluence.seen.authorized > before, 'the import job never called Confluence');
    const value = await g.admin.json(`/api/import/jobs/${job}`);
    save(c.folder, `import-${root}.json`, value);
    const report: Report = reportSchema.parse(value.report);
    const shown = { imported: await page.getByTestId('import-imported-count').innerText(), skipped: await page.getByTestId('import-skipped-count').innerText(), failed: await page.getByTestId('import-failed-count').innerText() };
    const failures = await page.getByTestId('import-failures').locator('li').allInnerTexts().catch(() => []);
    const links = await page.getByTestId('import-pages').getByRole('link').evaluateAll(els => els.map(el => ({ text: (el.textContent ?? '').trim(), href: new URL((el as HTMLAnchorElement).href).pathname })));
    await browser.shot(page, `import-report-${root}`);
    save(c.folder, `import-${root}-shown.json`, { shown, failures, links });
    assert.deepEqual(shown, { imported: String(report.imported.length), skipped: String(report.skipped.length), failed: String(report.failed.length) }, 'the report page counts differ from the job report');

    for (const f of report.failed) assert.ok(failures.some(t => t.includes(f.title) && t.length > f.title.length + 3), `the report does not show ${f.title} with its reason`);
    assert.deepEqual(links.map(l => l.href).sort(), report.imported.map(i => i.url).sort(), 'the report does not link every imported page');

    for (const i of report.imported) { assert.match(i.url, /^\/s\/[^/]+\/p\/[^/]+$/); assert.equal((await g.admin.raw(`/api/pages/${i.id}`)).status, 200, `imported page ${i.title} does not open`); }

    return { job, report, value };
  }

  // Fixture control: the existing job API imports the clean tree from the local Confluence server.
  g.phase('import control', async () => { await g.fresh('import-control'); g.admin = await http.firstAdmin(); });
  g.test('A5', 'control: the Confluence fixture imports through the existing job API', async () => {
    const started = await g.admin.json('/api/import/confluence', 'POST', { pageUrl: c.confluence.url('1001'), auth: { kind: 'pat', token: CONFLUENCE_TOKEN } });
    const id = z.string().parse(started.id); let job: Record<string, unknown> = started;

    for (let i = 0; i < 120 && !['done', 'error'].includes(String(job.status)); i++) { await new Promise(r => setTimeout(r, 500)); job = await g.admin.json(`/api/import/jobs/${id}`); }

    save(c.folder, 'A5-control.json', job);
    assert.equal(job.status, 'done', `the existing job ended ${String(job.status)}: ${String(job.error)}`); assert.equal(job.total, 3, 'the fixture tree has three pages');
  });
  g.phase('import', async () => { await g.fresh('import'); g.admin = await http.firstAdmin(); });
  g.test('A5', 'import starts the Confluence job and shows the report with counts and links', () => g.withPage(g.admin, async page => {
    const { report } = await runImport(page, '1001');
    assert.deepEqual(report.imported.map(i => i.title).sort(), ['Gate import child', 'Gate import root', 'Gate import second']);
    assert.equal(report.failed.length, 0); assert.equal(report.skipped.length, 0);
  }));

  async function reportLink(job: string, value: Record<string, unknown>) {
    const spaces = await adminSpaces(g.admin); note(`spaces after import: ${JSON.stringify(spaces.map(s => s.slug))}, target ${String(value.targetSpace)}`);

    for (const space of spaces) await g.withPage(g.admin, async page => {
      await browser.goto(page, `/s/${space.slug}`);
      const link = page.getByRole('link', { name: 'Import report', exact: true }); await link.waitFor();
      assert.equal(new URL(await link.evaluate(el => (el as HTMLAnchorElement).href)).pathname, `/import/${job}`, `space ${space.slug} links the wrong report`);
    });
  }

  g.phase('partial import', async () => { await g.fresh('partial-import'); g.admin = await http.firstAdmin(); });
  g.test('A6', 'a partial import keeps a report and the space links to it', () => g.withPage(g.admin, async page => {
    const { report, job, value } = await runImport(page, '2001');
    assert.deepEqual(report.failed.map(f => f.title), [CONFLUENCE_PAGES[2003].title], 'the failed page is not in the report');
    assert.deepEqual(report.imported.map(i => i.title).sort(), ['Gate partial fine', 'Gate partial root']);
    await reportLink(job, value);
  }));
  g.phase('refused import', async () => { await g.fresh('refused-import'); g.admin = await http.firstAdmin(); });
  g.test('A6', 'a failed import keeps a report, and any space it made links to it', () => g.withPage(g.admin, async page => {
    const { report, job, value } = await runImport(page, '3001');
    assert.ok(report.failed.some(f => f.title.includes(CONFLUENCE_PAGES[3001].title) || f.title.includes('3001')), 'the refused root is not in the report');
    await reportLink(job, value);
  }));


  // A8: jobs and reports live in Postgres, so a restart changes no answer.
  async function observe(job: string, space: string) {
    const api = await g.admin.raw(`/api/import/jobs/${job}`);

    const shown = await g.withPage(g.admin, async page => {
      await browser.goto(page, `/import/${job}`);
      const text = async (id: string) => page.getByTestId(id).innerText({ timeout: 5000 }).catch(() => null);
      const report = { imported: await text('import-imported-count'), skipped: await text('import-skipped-count'), failed: await text('import-failed-count'), failures: await page.getByTestId('import-failures').locator('li').allInnerTexts().catch(() => []), pages: await page.getByTestId('import-pages').getByRole('link').evaluateAll(els => els.map(el => (el as HTMLAnchorElement).getAttribute('href'))).catch(() => []) };
      await browser.goto(page, `/s/${space}`);
      const link = await page.getByRole('link', { name: 'Import report', exact: true }).getAttribute('href', { timeout: 5000 }).catch(() => null);

      return { report, link };
    });

    return { status: api.status, job: api.status === 200 ? JSON.parse(api.text) as unknown : api.text.slice(0, 200), ...shown };
  }

  g.phase('import restart', async () => { await g.fresh('import-restart'); g.admin = await http.firstAdmin(); });
  g.test('A8', 'an import report, its page and the space-home link answer the same after a restart', async () => {
    const started = await g.admin.json('/api/import/confluence', 'POST', { pageUrl: c.confluence.url('2001'), auth: { kind: 'pat', token: CONFLUENCE_TOKEN } });
    const id = z.string().parse(started.id); let job: Record<string, unknown> = started;

    for (let i = 0; i < 120 && !['done', 'error'].includes(String(job.status)); i++) { await new Promise(r => setTimeout(r, 500)); job = await g.admin.json(`/api/import/jobs/${id}`); }

    assert.ok(['done', 'error'].includes(String(job.status)), 'the import did not finish');
    const space = String(job.targetSpace ?? (await adminSpaces(g.admin))[0]?.slug ?? '');
    const before = await observe(id, space);
    await stack.restart();
    const after = await observe(id, space);
    save(c.folder, 'A8-restart.json', { before, after });
    assert.equal(after.status, 200, `GET /api/import/jobs/:id answers ${after.status} after the restart`);
    assert.deepEqual(after.job, before.job, 'the job answers differently after the restart');
    assert.ok(before.report.imported !== null && before.link, 'the report page or the space-home link is missing before the restart');
    assert.deepEqual(after.report, before.report, 'the report page answers differently after the restart');
    assert.equal(after.link, before.link, 'the space-home link answers differently after the restart');
  });
  importReportAcceptance(g);
}
