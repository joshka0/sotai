import assert from 'node:assert/strict';
import { z } from 'zod';
import { expect as expectPage } from '@playwright/test';
import { Actor, createSpace } from './api.ts';
import { CONFLUENCE_TOKEN } from './mocks.ts';
import { Gate } from './gate.ts';
import { note, save } from '../theme/evidence.ts';
import { signInScreen, signInWithEmail } from './sign-in.ts';

export function importReportAcceptance(g: Gate) {
  const { browser, http, c } = g;
  let owner: Actor;
  let stranger: Actor;
  let jobId: string;
  let space: string;
  let stored: Record<string, unknown>;
  const path = () => `/import/${jobId}`;
  const apiPath = () => `/api/import/jobs/${jobId}`;

  const report = z.object({
    imported: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })),
    skipped: z.array(z.object({ title: z.string(), reason: z.string() })),
    failed: z.array(z.object({ title: z.string(), reason: z.string() })),
  });

  g.phase('Foldkit report acceptance', async () => {
    await g.fresh('foldkit-report-acceptance');
    g.admin = await http.firstAdmin();
    space = await createSpace(g.admin, 'Report destination');
    owner = await http.accept(g.admin, 'report.owner@example.com', [{ node: space, role: 'editor' }]);
    stranger = await http.accept(g.admin, 'report.stranger@example.com');
    stored = await owner.json('/api/import/confluence', 'POST', {
      pageUrl: c.confluence.url('1001'), auth: { kind: 'pat', token: CONFLUENCE_TOKEN }, targetSpace: space,
    });
    jobId = z.string().parse(stored.id);

    for (let i = 0; i < 120 && !['done', 'error'].includes(String(stored.status)); i++) {
      await new Promise(resolve => setTimeout(resolve, 500));
      stored = await owner.json(apiPath());
    }

    assert.equal(stored.status, 'done', 'the owner fixture import must finish');
    assert.equal(report.parse(stored.report).imported.length, 3, 'the real import must create three readable pages');
    save(c.folder, 'foldkit-stored-report.json', stored);
  });

  g.test('A5', 'owner and instance admin read the same stored job; other callers cannot read it', async () => {
    assert.deepEqual(await owner.json(apiPath()), stored);
    assert.deepEqual(await g.admin.json(apiPath()), stored);
    const forbidden = await stranger.raw(apiPath());
    const anonymous = await http.raw(apiPath());
    // server/confluenceImportRoutes.ts hides another user's job with 404.
    assert.equal(forbidden.status, 404);
    assert.equal(anonymous.status, 401);
    save(c.folder, 'foldkit-report-access.json', { owner: 200, admin: 200, stranger: forbidden.status, anonymous: anonymous.status });
    await g.withPage(stranger, async page => {
      await browser.goto(page, path());
      await expectPage(page.getByRole('alert')).toHaveText('Not found.');
      await expectPage(page.getByTestId('import-pages')).toHaveCount(0);
      await expectPage(signInScreen(page)).toHaveCount(0);
      await browser.shot(page, 'foldkit-report-forbidden');
    });
  });

  g.test('A5', 'sign-in protects the report and retains the requested route', () => g.withPage(null, async page => {
    await browser.goto(page, path());
    await expectPage(signInScreen(page)).toBeVisible();
    assert.equal(new URL(page.url()).pathname, path());
    await expectPage(page.getByTestId('import-pages')).toHaveCount(0);
    await signInWithEmail(page, owner.email);
    await expectPage(page.getByTestId('import-imported-count')).toHaveText('3');
    assert.equal(new URL(page.url()).pathname, path());
    await browser.shot(page, 'foldkit-report-after-signin');
  }));

  g.test('A5', 'keyboard activation opens the imported URL and the destination in the real router', () => g.withPage(owner, async page => {
    await browser.goto(page, path());
    const imported = report.parse(stored.report).imported[0];
    const link = page.getByTestId('import-pages').getByRole('link', { name: imported.title, exact: true });
    await expectPage(link).toHaveAttribute('href', imported.url);
    await link.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
    await expectPage(link).toBeFocused(); await page.keyboard.press('Enter');
    await page.waitForURL(browser.url(imported.url));
    await expectPage(page.getByRole('main').getByRole('heading', { name: imported.title, exact: true }).first()).toBeVisible();
    await browser.shot(page, 'foldkit-imported-page-navigation');
    await browser.goto(page, path());
    const back = page.getByRole('link', { name: 'Back to workspace', exact: true });
    await expectPage(back).toHaveAttribute('href', `/s/${space}`);
    await back.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
    await expectPage(back).toBeFocused(); await page.keyboard.press('Enter');
    await browser.onSpaceHome(page, space);
  }));

  g.test('A5', 'a missing stored job ends loading with a localized error', () => g.withPage(owner, async page => {
    await browser.goto(page, '/import/missing-acceptance-job');
    await expectPage(page.getByRole('alert')).toHaveText('Not found.');
    await expectPage(page.getByRole('status')).toHaveCount(0);
    await expectPage(page.getByTestId('import-pages')).toHaveCount(0);
    await browser.shot(page, 'foldkit-report-not-found');
  }));

  g.test('A5', 'an expired session on the next poll returns to sign-in and removes private rows', async () => {
    const session = await http.signIn(owner.email);
    assert.equal(session.status, 200);
    const actor = new Actor(http, http.cookieOf(session.headers), owner.email, owner.id);
    await g.withPage(actor, async page => {
      let requests = 0;
      await page.route(browser.url(apiPath()), async route => {
        requests++;

        if (requests === 1) {
          await route.fulfill({ response: await route.fetch(), json: { ...stored, status: 'running' } });
        } else {
          const signedOut = await page.request.post(browser.url('/api/auth/sign-out'), { headers: { Origin: g.stack.base }, data: {} });
          assert.equal(signedOut.status(), 200);
          await route.continue();
        }
      });
      await browser.goto(page, path());
      await expectPage(page.getByTestId('import-imported-count')).toHaveText('3');
      await expectPage(signInScreen(page)).toBeVisible();
      await expectPage(page.getByTestId('import-pages')).toHaveCount(0);
      assert.equal(new URL(page.url()).pathname, path());
      save(c.folder, 'foldkit-expired-session.json', { requests });
      await browser.shot(page, 'foldkit-report-session-expired');
    });
  });

  g.test('A5', 'logout disposes a pending poll; a late response cannot enter another user session', async () => {
    const session = await http.signIn(owner.email);
    assert.equal(session.status, 200);
    const actor = new Actor(http, http.cookieOf(session.headers), owner.email, owner.id);
    await g.withPage(actor, async page => {
      let requests = 0;
      let release = () => {};

      let notifyPoll = () => {};

      const held = new Promise<void>(resolve => { release = resolve; });
      const polled = new Promise<void>(resolve => { notifyPoll = resolve; });
      await page.route(browser.url(apiPath()), async route => {
        requests++;
        const response = await route.fetch();

        if (requests === 1) await route.fulfill({ response, json: { ...stored, status: 'running' } });
        else {
          notifyPoll(); await held;
          await route.fulfill({ response }).catch(error => note(`late report response canceled: ${String(error)}`));
        }
      });

      try {
        await browser.goto(page, path());
        await expectPage(page.getByTestId('import-imported-count')).toHaveText('3');
        await Promise.race([polled, new Promise<never>((_resolve, reject) => {
          const timer = setTimeout(() => reject(new assert.AssertionError({ message: 'the running job never polls' })), 8000);
          polled.then(() => clearTimeout(timer));
        })]);
        const signedOut = await page.request.post(browser.url('/api/auth/sign-out'), { headers: { Origin: g.stack.base }, data: {} });
        assert.equal(signedOut.status(), 200);
        assert.equal((await page.request.get(browser.url(apiPath()))).status(), 401);
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await expectPage(signInScreen(page)).toBeVisible();
        await expectPage(page.getByTestId('import-pages')).toHaveCount(0);
        assert.equal(new URL(page.url()).pathname, path(), 'auth withdrawal must retire the still-mounted report');
        release();
        await signInWithEmail(page, stranger.email);
        await expectPage(page.getByRole('alert')).toHaveText('Not found.');
        await expectPage(page.getByTestId('import-pages')).toHaveCount(0);
        await browser.shot(page, 'foldkit-report-after-user-change');
        save(c.folder, 'foldkit-logout-poll.json', { requests, lateResponseReleased: true });
      } finally { release(); }
    });
  });

  for (const viewport of ['desktop', 'phone'] as const) g.test('A6', `merged report retains job error, warnings and rows at ${viewport} width`, () => g.withPage(owner, async page => {
    await page.route(browser.url(apiPath()), async route => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...stored, status: 'error', error: 'Retained import error', warnings: ['First warning', 'Second warning', 'First warning'] } });
    });
    await browser.goto(page, path());
    await expectPage(page.getByRole('alert')).toHaveText('The import stopped: Retained import error');
    await expectPage(page.getByTestId('import-imported-count')).toHaveText(String(report.parse(stored.report).imported.length));
    await expectPage(page.getByRole('heading', { name: 'Warnings', exact: true })).toBeVisible();
    await expectPage(page.getByTestId('import-warnings').getByRole('listitem')).toHaveText(['First warning', 'Second warning', 'First warning']);
    await expectPage(page.getByRole('status')).toHaveCount(0);
    assert.deepEqual(await browser.layout(page, `merged-report-${viewport}`), []);
    await browser.shot(page, `merged-report-error-warnings-${viewport}`);
    await browser.goto(page, '/import/missing-acceptance-job'); await expectPage(page.getByRole('alert')).toHaveText('Not found.');
    await expectPage(page.getByTestId('import-warnings')).toHaveCount(0); await expectPage(page.getByText('The import stopped: Retained import error', { exact: true })).toHaveCount(0);
  }, 'light', viewport));

  g.screenChecks('Foldkit import report', async page => {
    await browser.goto(page, path());
    await expectPage(page.getByTestId('import-imported-count')).toHaveText('3');
  }, async () => owner);
  g.screenChecks('Foldkit missing import report', async page => {
    await browser.goto(page, '/import/missing-acceptance-job');
    await expectPage(page.getByRole('alert')).toHaveText('Not found.');
  }, async () => owner);
  g.screenChecks('Foldkit loading import report', async page => {
    let release = () => {};

    const closed = new Promise<void>(resolve => { release = resolve; });
    page.once('close', release);
    await page.route(browser.url(apiPath()), async route => {
      await closed;
      await route.abort().catch(() => undefined);
    });
    await page.goto(browser.url(path()));
    await expectPage(page.getByRole('status')).toHaveText('Working…');
  }, async () => owner);
}
