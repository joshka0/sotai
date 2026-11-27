import assert from 'node:assert/strict';
import { expect as expectPage, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor, createSpace, flatten, tree } from './api.ts';
import { Gate } from './gate.ts';
import { CONFLUENCE_TOKEN } from './mocks.ts';
import { save } from '../theme/evidence.ts';
import { followDocumentLink, observeProviders } from './root-observation.ts';
import { rootRegressions } from './root-regressions.ts';
import { rootContextAcceptance } from './root-context-acceptance.ts';
import { rootLocaleAcceptance } from './root-locale-acceptance.ts';
import { rootLocaleRaceAcceptance } from './root-locale-race-acceptance.ts';
import { signInScreen, signInWithEmail } from './sign-in.ts';

export function rootAcceptance(g: Gate) {
  const { browser, http, c } = g;
  let space: string;
  let secondSpace: string;
  let pageId: string;
  let folder: string;
  let folderPath: string;
  let token: string;
  let invite: string;
  let jobId: string;
  let viewer: Actor;
  const pageRoute = () => `/s/${space}/p/${pageId}`;
  const reportRoute = () => `/import/${jobId}`;

  async function ready(page: Page, route: string, title: string) {
    await browser.goto(page, route);
    await expectPage(page.getByRole('heading', { name: title, exact: true }).first()).toBeVisible();
    await expectPage(page.getByRole('heading', { name: 'Application Crash' })).toHaveCount(0);
  }

  g.phase('Foldkit root acceptance', async () => {
    await g.fresh('foldkit-root');
    g.admin = await http.firstAdmin();
    space = await createSpace(g.admin, 'Root workspace');
    secondSpace = await createSpace(g.admin, 'Second workspace');
    folder = z.string().parse((await g.admin.json('/api/folders', 'POST', { parent: space, name: 'Guides' })).id);
    pageId = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: folder, title: 'Root route sentinel' })).id);
    await g.admin.json(`/api/pages/${pageId}`, 'PUT', { markdown: '# Root route sentinel\n\n## Route heading\n\nRoot acceptance body.\n' });
    const storedFolder = flatten(await tree(g.admin, space)).find((node) => node.id === folder);
    assert.ok(storedFolder, 'the created folder must appear in its space tree');
    assert.equal(storedFolder.kind, 'folder');
    assert.equal(storedFolder.title, 'Guides');
    folderPath = z.string().min(1).parse(storedFolder.path);
    token = z.string().parse((await g.admin.json(`/api/nodes/${pageId}/share-links`, 'POST', {})).token);
    await g.admin.json(`/api/nodes/${space}/publication`, 'PUT', {});
    await g.admin.json(`/api/spaces/${space}/public-settings`, 'PUT', {
      subdomain: null,
      domain: 'root.localhost',
      allowDownload: false,
      allowAssistant: false,
      indexing: false,
      primaryHost: 'path',
    });
    invite = await http.invite(g.admin, 'root.invitee@example.com');
    viewer = await http.accept(g.admin, 'root.viewer@example.com');

    let job = await g.admin.json('/api/import/confluence', 'POST', {
      pageUrl: c.confluence.url('1001'),
      auth: { kind: 'pat', token: CONFLUENCE_TOKEN },
      targetSpace: space,
    });

    jobId = z.string().parse(job.id);

    for (let attempt = 0; attempt < 120 && !['done', 'error'].includes(String(job.status)); attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      job = await g.admin.json(`/api/import/jobs/${jobId}`);
    }

    assert.equal(job.status, 'done', 'real import prerequisite must finish');
  });

  g.test('A5', 'S3A1-01/10/14/17/41 native links create one history entry and Back/Forward restores one destination', async () =>
    g.withPage(g.admin, async (page) => {
      await ready(page, reportRoute(), 'Import report');
      const origin = await page.evaluate(() => performance.timeOrigin);
      const length = await page.evaluate(() => history.length);
      const link = page.getByTestId('import-pages').getByRole('link').first();
      const target = await link.getAttribute('href');
      assert.ok(target);
      await link.click();
      await page.waitForURL((url) => url.pathname === new URL(target, page.url()).pathname);
      await expectPage(page.locator('.sotai-markdown').first()).toBeVisible();
      assert.equal(await page.evaluate(() => performance.timeOrigin), origin, 'ordinary link reloaded the document');
      assert.equal(await page.evaluate(() => history.length), length + 1, 'one link click pushed two entries');
      await page.goBack();
      await expectPage(page.getByRole('heading', { name: 'Import report', exact: true })).toBeVisible();
      await expectPage(page.locator('.sotai-markdown:visible')).toHaveCount(0);
      await page.goForward();
      await expectPage(page.locator('.sotai-markdown').first()).toBeVisible();
      await expectPage(page.getByRole('heading', { name: 'Import report', exact: true })).toHaveCount(0);
      await browser.shot(page, 'root-history-forward');
    }),
  );

  g.test('A5', 'S3A1-02/18/23 direct page and folder links keep parameters, search, hash and reload', async () =>
    g.withPage(g.admin, async (page) => {
      await ready(page, `${pageRoute()}?keep=1#route-heading`, 'Root route sentinel');
      assert.equal(new URL(page.url()).search, '?keep=1');
      assert.equal(new URL(page.url()).hash, '#route-heading');
      await expectPage(page.locator('.sotai-markdown')).toContainText('Root acceptance body.');
      await page.reload();
      await expectPage(page.locator('.sotai-markdown')).toContainText('Root acceptance body.');
      await ready(page, `/s/${space}/d/${folderPath}`, 'Guides');
      const document = page.getByRole('main').getByRole('button', { name: 'Root route sentinel', exact: true });
      await expectPage(document).toBeVisible();
      await document.click();
      await page.waitForURL((url) => url.pathname === pageRoute());
      await expectPage(page.locator('.sotai-markdown')).toContainText('Root acceptance body.');
      await browser.shot(page, 'root-folder-deep-link');
    }),
  );

  g.test('A5', 'S3A1-01/21/22/40/48 one provider set and one events connection survive private React/native navigation', async () =>
    g.withPage(g.admin, async (page) => {
      await observeProviders(page);
      const opened: string[] = [];
      const active = new Set<object>();
      let closed = 0;
      page.on('websocket', (socket) => {
        if (new URL(socket.url()).pathname !== '/events') return;
        opened.push('/events');
        active.add(socket);
        socket.on('close', () => {
          active.delete(socket);
          closed++;
        });
      });
      await ready(page, `/s/${space}`, 'Root workspace');
      await expectPage.poll(() => page.evaluate(() => window.__foldkitAcceptance.authProviders)).toBe(1);
      const initial = await page.evaluate(() => window.__foldkitAcceptance);
      assert.equal(initial.queryProviders, 1);
      assert.equal(initial.settingsProviders, 1);
      assert.equal(initial.applicationRoots, 1);
      await expectPage.poll(() => active.size).toBe(1);

      for (const route of [reportRoute(), '/trash', `/s/${secondSpace}`, pageRoute()]) {
        await (await followDocumentLink(page, route)).click();
        await page.waitForURL((url) => url.pathname === route);
        await expectPage(page.getByRole('main').first()).toBeVisible();
        await expectPage.poll(() => page.evaluate(() => window.__foldkitAcceptance.authProviders)).toBe(1);
        assert.deepEqual(await page.evaluate(() => window.__foldkitAcceptance), initial, 'private navigation changed provider ownership');
        assert.equal(opened.length, 1);
        assert.equal(active.size, 1);
        assert.equal(closed, 0);
      }

      save(c.folder, 'root-provider-events.json', { initial, opened, closed, active: active.size });
      await (await followDocumentLink(page, `/public/${space}/p/${pageId}`)).click();
      await expectPage(page.locator('.sotai-markdown').first()).toBeVisible();
      await expectPage.poll(() => active.size).toBe(0);
      assert.equal(closed, 1);
      await expectPage.poll(() => page.evaluate(() => window.__foldkitAcceptance.authProviders)).toBe(0);
    }),
  );

  for (const signedIn of [false, true])
    for (const surface of ['public-home', 'public-page', 'share', 'invite', 'public-error', 'share-unmatched', 'invite-unmatched'] as const) {
      g.test('A5', `S3A1-03/04/38 ${surface} stays outside the private branch (${signedIn ? 'session' : 'guest'})`, async () =>
        g.withPage(signedIn ? g.admin : null, async (page) => {
          let events = 0;
          page.on('websocket', (socket) => {
            if (new URL(socket.url()).pathname === '/events') events++;
          });

          const routes = {
            'public-home': `/public/${space}`,
            'public-page': `/public/${space}/p/${pageId}`,
            share: `/share/${token}`,
            invite: `/invite/${invite}`,
            'public-error': '/public',
            'share-unmatched': `/share/${token}/unmatched`,
            'invite-unmatched': `/invite/${invite}/unmatched`,
          };

          await browser.goto(page, routes[surface]);

          if (surface === 'public-page' || surface === 'share')
            await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');

          if (surface === 'public-home') await expectPage(page.getByText('Root workspace', { exact: true }).first()).toBeVisible();

          if (surface === 'invite') {
            if (signedIn) {
              await expectPage(page.getByText("You're already signed in as Gate Admin.", { exact: true })).toBeVisible();
              await expectPage(page.getByRole('button', { name: 'Continue', exact: true })).toHaveCount(0);
              await expectPage(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
            } else await expectPage(page.getByText(/invited|invitation|accept/i).first()).toBeVisible();
          }

          if (surface === 'public-error') await expectPage(page.getByRole('heading').first()).toBeVisible();
          await expectPage(signInScreen(page)).toHaveCount(0);
          await expectPage(page.locator('[data-sotai-sidebar]')).toHaveCount(0);
          assert.equal(events, 0);
          await browser.shot(page, `root-${surface}-${signedIn ? 'session' : 'guest'}`);
        }),
      );
    }

  g.test('A5', 'S3A1-02/19/32 guest sign-in round trip keeps deep link and removes only sign-in/SSO query values', async () =>
    g.withPage(null, async (page) => {
      const route = `${pageRoute()}?signin=1&error=access_denied&error_description=neutral&keep=1#route-heading`;
      await browser.goto(page, route);
      await expectPage(signInScreen(page)).toBeVisible();
      await expectPage.poll(() => new URL(page.url()).searchParams.has('error')).toBe(false);
      await signInWithEmail(page, g.admin.email);
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');
      const url = new URL(page.url());
      assert.equal(url.pathname, pageRoute());
      assert.equal(url.search, '?keep=1');
      assert.equal(url.hash, '#route-heading');
      await browser.shot(page, 'root-login-round-trip');
    }),
  );

  for (const [alias, tab] of [
    ['users', 'people'],
    ['spaces', 'spaces'],
  ])
    g.test('A5', `S3A1-06 /admin/${alias} waits for auth and replaces with the correct tab`, async () =>
      g.withPage(null, async (page) => {
        await browser.goto(page, `/admin/${alias}`);
        await expectPage(signInScreen(page)).toBeVisible();
        assert.equal(new URL(page.url()).pathname, `/admin/${alias}`);
        await signInWithEmail(page, g.admin.email);
        await page.waitForURL((url) => url.pathname === '/admin/access' && url.search === `?tab=${tab}`);
        assert.equal(await page.evaluate(() => history.state.idx ?? 0), 0, 'alias used push instead of replace');
        await browser.shot(page, `root-alias-${alias}`);
      }),
    );

  g.test('A5', 'S3A1-05 root uses an allowed remembered space and rejects a forbidden one', async () => {
    await g.withPage(g.admin, async (page) => {
      await page.addInitScript((value) => localStorage.setItem('sotai:last-space', value), secondSpace);
      await browser.goto(page, '/');
      await browser.onSpaceHome(page, secondSpace);
    });
    const allowed = await viewer.spaces();
    assert.ok(
      allowed.some((item) => item.slug === space),
      'the published workspace is an allowed fallback',
    );
    assert.ok(!allowed.some((item) => item.slug === secondSpace), 'the remembered private workspace must be forbidden');
    await g.withPage(viewer, async (page) => {
      await page.addInitScript((value) => localStorage.setItem('sotai:last-space', value), secondSpace);
      await browser.goto(page, '/');
      await browser.onSpaceHome(page, space);
      assert.notEqual(new URL(page.url()).pathname, `/s/${secondSpace}`);
      await expectPage(page.getByRole('heading', { name: 'Second workspace', exact: true })).toHaveCount(0);
    });
  });

  g.test('A5', 'S3A1-11 modified native link opens a new tab without changing the report', async () =>
    g.withPage(g.admin, async (page) => {
      await ready(page, reportRoute(), 'Import report');
      const popup = page.context().waitForEvent('page');
      await page
        .getByTestId('import-pages')
        .getByRole('link')
        .first()
        .click({ modifiers: ['ControlOrMeta'] });
      const opened = await popup;

      try {
        await opened.waitForLoadState('domcontentloaded');
        await expectPage(opened.locator('.sotai-markdown').first()).toBeVisible();
        assert.equal(new URL(page.url()).pathname, reportRoute());
      } finally {
        await opened.close();
      }
    }),
  );

  g.test('A5', 'S3A1-13/14/15 consecutive same-path entries keep distinct state and search through Back/Forward', async () =>
    g.withPage(g.admin, async (page) => {
      await ready(page, '/trash?keep=1', 'Trash');
      await (await followDocumentLink(page, '/trash?keep=1&space=one')).click();
      await page.waitForURL((url) => url.searchParams.get('space') === 'one');
      const first = await page.evaluate(() => history.state.key);
      await (await followDocumentLink(page, '/trash?keep=1&space=two')).click();
      await page.waitForURL((url) => url.searchParams.get('space') === 'two');
      const second = await page.evaluate(() => history.state.key);
      assert.notEqual(first, second);
      await page.goBack();
      assert.equal(new URL(page.url()).search, '?keep=1&space=one');
      assert.equal(await page.evaluate(() => history.state.key), first);
      await page.goForward();
      assert.equal(new URL(page.url()).search, '?keep=1&space=two');
      assert.equal(await page.evaluate(() => history.state.key), second);
      await expectPage(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();
    }),
  );
  rootRegressions(g, () => ({ space, secondSpace, pageId, folderPath, token, invite, jobId }));
  rootContextAcceptance(g, () => ({ space, pageId }));
  rootLocaleAcceptance(g, () => ({ space, pageId }));
  rootLocaleRaceAcceptance(g, () => ({ space, pageId }));
}
