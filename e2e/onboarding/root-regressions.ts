import assert from 'node:assert/strict';
import { expect as expectPage, type Page } from '@playwright/test';
import { z } from 'zod';
import { Gate } from './gate.ts';
import { followDocumentLink, observeProviders, pushRetainedRoute } from './root-observation.ts';
import { signInScreen, signInWithEmail } from './sign-in.ts';

interface Fixture {
  space: string;
  secondSpace: string;
  pageId: string;
  folderPath: string;
  token: string;
  invite: string;
  jobId: string;
}

export function rootRegressions(g: Gate, fixture: () => Fixture) {
  const { browser, c } = g;

  for (const screen of ['graph', 'settings', 'access', 'analytics', 'consent', 'not-found', 'empty-folder'] as const) {
    g.test('A5', `S3A1-03/23/29 private deep link ${screen} selects its retained view and shell`, async () =>
      g.withPage(g.admin, async (page) => {
        const { space, folderPath } = fixture();

        const routes = {
          graph: `/s/${space}/graph`,
          settings: `/s/${space}/settings`,
          access: '/admin/access',
          analytics: '/admin/assistant',
          consent: '/oauth/consent?keep=1',
          'not-found': '/acceptance-unmatched',
          'empty-folder': `/s/${space}/d/`,
        };

        await browser.goto(page, routes[screen]);

        if (screen === 'graph') await expectPage(page.getByRole('button', { name: 'Zoom in', exact: true })).toBeVisible();

        if (screen === 'settings') await expectPage(page.getByRole('heading', { name: 'Site & PDF settings', exact: true })).toBeVisible();

        if (screen === 'access') await expectPage(page.getByRole('heading', { name: 'Access', exact: true })).toBeVisible();

        if (screen === 'analytics') await expectPage(page.getByRole('heading', { name: 'Assistant analytics', exact: true })).toBeVisible();

        if (screen === 'consent')
          await expectPage(page.getByText('This authorization link is not valid. Start the connection again from the app.', { exact: true })).toBeVisible();

        if (screen === 'not-found') await expectPage(page.getByText('404', { exact: true })).toBeVisible();

        if (screen === 'empty-folder') {
          const folder = page.getByRole('main').getByRole('button', { name: 'Guides', exact: true });
          await expectPage(folder).toBeVisible();
          await folder.click();
          await page.waitForURL((url) => url.pathname === `/s/${space}/d/${folderPath}`);
          await expectPage(page.getByRole('main').getByRole('heading', { name: 'Guides', exact: true })).toBeVisible();
        }

        await expectPage(page.locator('[data-sotai-sidebar]')).toHaveCount(['graph', 'settings', 'empty-folder'].includes(screen) ? 1 : 0);
        await expectPage(page.getByRole('heading', { name: 'Application Crash' })).toHaveCount(0);
        await browser.shot(page, `root-private-${screen}`);
      }),
    );
  }

  for (const screen of ['home', 'page', 'public-alias', 'space-alias', 'other-space', 'unknown', 'share', 'invite'] as const) {
    g.test('A5', `S3A1-03/04/57 real host boot metadata and ${screen} select the public branch`, async () =>
      g.withPage(null, async (page) => {
        const { space, secondSpace, pageId, token, invite } = fixture();
        const base = new URL(g.stack.base);
        base.hostname = 'root.localhost';

        const paths = {
          home: '/',
          page: `/p/${pageId}`,
          'public-alias': `/public/${space}/p/${pageId}?keep=1#route-heading`,
          'space-alias': `/s/${space}/p/${pageId}?keep=1#route-heading`,
          'other-space': `/s/${secondSpace}`,
          unknown: '/unmatched',
          share: `/share/${token}`,
          invite: `/invite/${invite}`,
        };

        await browser.goto(page, new URL(paths[screen], base).href);
        await expectPage(page.locator('meta[name="sotai-public-site"]')).toHaveAttribute('content', space);

        if (['page', 'public-alias', 'space-alias', 'share'].includes(screen))
          await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');

        if (['home', 'unknown', 'other-space'].includes(screen)) {
          await expectPage(page.getByText('Root workspace', { exact: true }).first()).toBeVisible();
          assert.equal(new URL(page.url()).pathname, '/');
        }

        if (screen === 'public-alias' || screen === 'space-alias') {
          assert.equal(new URL(page.url()).pathname, `/p/${pageId}`);
          assert.equal(new URL(page.url()).search, '?keep=1');
          assert.equal(new URL(page.url()).hash, '#route-heading');
        }

        if (screen === 'invite') await expectPage(page.getByText(/invited|invitation|accept/i).first()).toBeVisible();
        await expectPage(signInScreen(page)).toHaveCount(0);
        await expectPage(page.locator('[data-sotai-sidebar]')).toHaveCount(0);
        await browser.shot(page, `root-host-${screen}`);
      }),
    );
  }

  g.test('A5', 'S3A1-23/27/30 native/private/public transitions publish current header and metadata', async () =>
    g.withPage(g.admin, async (page) => {
      const { space, pageId, jobId } = fixture();
      await browser.goto(page, `/s/${space}/p/${pageId}`);
      await expectPage(page.getByRole('heading', { name: 'Root route sentinel', exact: true }).first()).toBeVisible();
      await expectPage(page).toHaveTitle(/Root route sentinel/);
      const properties = page.getByRole('button', { name: /^Properties \(\d+\)$/ });
      await properties.click();
      await expectPage(page.getByRole('region', { name: 'Page properties', exact: true })).toBeVisible();
      await expectPage(page.getByText('Root route sentinel', { exact: true }).first()).toBeVisible();
      await page.keyboard.press('Escape');
      await (await followDocumentLink(page, `/import/${jobId}`)).click();
      await expectPage(page.getByRole('heading', { name: 'Import report', exact: true })).toBeVisible();
      await expectPage(properties).toHaveCount(0);
      await expectPage(page.getByRole('region', { name: 'Page properties', exact: true })).toHaveCount(0);
      await (await followDocumentLink(page, `/public/${space}/p/${pageId}`)).click();
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');
      await expectPage(page).toHaveTitle(/Root route sentinel/);
      await expectPage(page.locator('html')).toHaveAttribute('lang', 'en');
    }),
  );

  for (const feature of ['report', 'trash'] as const)
    g.test('A5', `S3A1-43/46/56/61 leaving an in-flight ${feature} read does not crash or revive the old view`, async () =>
      g.withPage(g.admin, async (page) => {
        const { jobId, space } = fixture();

        let release: () => void = () => {
          throw new Error('held request not registered');
        };

        const held = new Promise<void>((resolve) => {
          release = resolve;
        });

        let arrived = false;
        const api = feature === 'report' ? `/api/import/jobs/${jobId}` : '/api/trash';
        await page.route(`**${api}*`, async (route) => {
          const response = await route.fetch();
          arrived = true;
          await held;
          await route.fulfill({ response }).catch((error) => {
            if (!page.isClosed() && !/intercept|closed|abort/i.test(String(error))) throw error;
          });
        });

        try {
          await page.goto(browser.url(feature === 'report' ? `/import/${jobId}` : '/trash'));
          await expectPage.poll(() => arrived).toBe(true);
          await (await followDocumentLink(page, `/s/${space}`)).click();
          await browser.onSpaceHome(page, space);
          release();
          await expectPage(page.getByRole('heading', { name: 'Application Crash' })).toHaveCount(0);
          await expectPage(page.getByRole('heading', { name: feature === 'report' ? 'Import report' : 'Trash', exact: true })).toHaveCount(0);
          await browser.shot(page, `root-retired-${feature}`);
        } finally {
          release();
        }
      }),
    );

  g.test('A5', 'S3A1-49 tree events still refresh the retained sidebar after native navigation', async () =>
    g.withPage(g.admin, async (page) => {
      const { space, jobId } = fixture();
      await browser.goto(page, `/s/${space}`);
      await browser.onSpaceHome(page, space);
      await (await followDocumentLink(page, `/import/${jobId}`)).click();
      await expectPage(page.getByRole('heading', { name: 'Import report', exact: true })).toBeVisible();
      await page.getByRole('link', { name: 'Back to workspace', exact: true }).click();
      await browser.onSpaceHome(page, space);
      const created = z.object({ id: z.string() }).parse(await g.admin.json('/api/pages', 'POST', { parent: space, title: 'Live route event sentinel' }));
      const entry = page.locator('[data-sotai-sidebar]').getByRole('button', { name: 'Live route event sentinel', exact: true });
      await expectPage(entry).toBeVisible();
      await entry.click();
      await page.waitForURL((url) => url.pathname === `/s/${space}/p/${created.id}`);
      await expectPage(page.getByRole('heading', { name: 'Live route event sentinel', exact: true }).first()).toBeVisible();
      await browser.shot(page, 'root-events-tree-refresh');
    }),
  );

  g.test('A5', 'S3A1-16/18 one-shot editing state survives the root and clears by replacement', async () =>
    g.withPage(g.admin, async (page) => {
      const { space, pageId } = fixture();
      await observeProviders(page);
      await browser.goto(page, '/trash');
      await expectPage(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();
      const length = await page.evaluate(() => history.length);
      const target = `/s/${space}/p/${pageId}?keep=1#route-heading`;
      await pushRetainedRoute(page, { url: target, state: { startEditing: true } });
      await expectPage(page.locator('.cm-editor').first()).toBeVisible();
      await expectPage.poll(() => page.evaluate(() => history.state.usr)).toBeNull();
      assert.equal(await page.evaluate(() => history.length), length + 1);
      assert.equal(new URL(page.url()).search, '?keep=1');
      assert.equal(new URL(page.url()).hash, '#route-heading');
      await page.reload();
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Root acceptance body.');
    }),
  );

  g.test('A5', 'S3A1-12 same-origin API document links keep their actual response', async () =>
    g.withPage(g.admin, async (page) => {
      await browser.goto(page, '/trash');
      await expectPage(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();

      const response = page.waitForResponse(
        (response) => new URL(response.url()).pathname === '/api/auth/state' && response.request().resourceType() === 'document',
      );

      await (await followDocumentLink(page, '/api/auth/state')).click();
      const document = await response;
      assert.equal(document.status(), 200);
      assert.match(document.headers()['content-type'], /json/);
      assert.equal(new URL(page.url()).pathname, '/api/auth/state');
      await expectPage(page.getByText('404', { exact: true })).toHaveCount(0);
    }),
  );

  g.test('A5', 'S3A1-24/50 assistant draft survives same-space, cross-space, home and native navigation', async () => {
    await g.admin.json('/api/admin/assistant/runtime', 'PUT', { runtime: 'bedrock', bedrockModelId: 'eu.anthropic.claude-haiku-5-5' });

    try {
      await g.withPage(g.admin, async (page) => {
        const { space, secondSpace, pageId, jobId } = fixture();
        await page.addInitScript(() => sessionStorage.setItem('sotai:assistant-open', '1'));
        await browser.goto(page, `/s/${space}/p/${pageId}`);
        const draft = page.locator('textarea').last();
        await draft.fill('Unsent root acceptance draft');

        for (const url of [`/s/${space}`, `/s/${secondSpace}`, `/import/${jobId}`, '/trash', `/s/${space}/p/${pageId}`]) {
          await (await followDocumentLink(page, url)).click();
          await page.waitForURL((location) => location.pathname === url);
          await expectPage(draft).toHaveValue('Unsent root acceptance draft');
        }

        await browser.shot(page, 'root-assistant-draft');
      });
    } finally {
      await g.admin.json('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' });
    }
  });

  const signedQuery = (extra = '') =>
    `client_id=mcp-acceptance&scope=read%20write&sig=acceptance-signature&ba_param=client_id&ba_param=scope&ba_param=ba_param${extra}`;

  const mockClient = (page: Page, name = 'Acceptance connector') =>
    page.route('**/api/auth/oauth2/public-client*', (route) => route.fulfill({ json: { client_name: name } }));

  const answerWith = async (page: Page, url: string, held: Promise<void> = Promise.resolve()) => {
    const posted: { accept?: boolean; oauth_query?: string }[] = [];
    await page.route('**/api/auth/oauth2/consent', async (route) => {
      posted.push(route.request().postDataJSON());
      await held;
      await route.fulfill({ json: { redirect: true, url } });
    });

    return posted;
  };

  g.test('A5', 'SC-47/48 consent shows the session user, answers, and opens the address in the response', async () =>
    g.withPage(g.admin, async (page) => {
      let release = () => {};

      const held = new Promise<void>((resolve) => {
        release = resolve;
      });

      await mockClient(page);
      const posted = await answerWith(page, new URL('/acceptance-oauth-callback?code=granted', g.stack.base).href, held);
      await browser.goto(page, `/oauth/consent?${signedQuery()}`);
      await expectPage(page.getByRole('heading', { level: 1, name: /^Acceptance connector wants to use your / })).toBeVisible();
      await expectPage(page.getByText(`(${g.admin.email}).`, { exact: false })).toBeVisible();
      await page.getByRole('button', { name: 'Allow', exact: true }).click();
      await expectPage(page.getByRole('button', { name: 'Allow', exact: true })).toBeDisabled();
      await expectPage(page.getByRole('button', { name: 'Deny', exact: true })).toBeDisabled();
      release();
      await page.waitForURL((url) => url.pathname === '/acceptance-oauth-callback');
      assert.equal(new URL(page.url()).searchParams.get('code'), 'granted');
      assert.equal(posted.length, 1);
      assert.equal(posted[0].accept, true);
      assert.match(String(posted[0].oauth_query), /sig=acceptance-signature/);
    }),
  );

  g.test('A5', 'SC-47 an address the auth client refuses is not opened', async () =>
    g.withPage(g.admin, async (page) => {
      await page.addInitScript(() => {
        Object.defineProperty(window, '__opened', { value: [], writable: true });
      });
      await mockClient(page);
      await answerWith(page, 'javascript:window.__opened.push(1)');
      await browser.goto(page, `/oauth/consent?${signedQuery()}`);
      const before = page.url();
      const answered = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/auth/oauth2/consent');
      await page.getByRole('button', { name: 'Deny', exact: true }).click();
      await answered;
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal(page.url(), before);
      assert.deepEqual(await page.evaluate(() => (window as unknown as { __opened: number[] }).__opened), []);
    }),
  );

  for (const mode of ['light', 'dark'] as const)
    g.test('A5', `SC-49/92 a long client name and scope list stay inside the phone frame in ${mode} mode`, async () =>
      g.withPage(
        g.admin,
        async (page) => {
          const scopes = Array.from({ length: 24 }, (_, index) => `resource:${'segment'.repeat(6)}:${index}`).join('%20');
          await mockClient(page, `Connector-${'LongName'.repeat(20)}`);
          await browser.goto(page, `/oauth/consent?${signedQuery().replace('scope=read%20write', `scope=${scopes}`)}`);
          const allow = page.getByRole('button', { name: 'Allow', exact: true });
          await allow.scrollIntoViewIfNeeded();
          await expectPage(allow).toBeInViewport({ ratio: 1 });
          await expectPage(page.getByRole('button', { name: 'Deny', exact: true })).toBeInViewport({ ratio: 1 });
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the page scrolls sideways at phone width');
          await browser.shot(page, `root-consent-phone-${mode}`);
        },
        mode,
        'phone',
      ),
    );

  g.test('A5', 'SC-50 a signed-out visit signs in and returns to the consent address with its full query', async () =>
    g.withPage(null, async (page) => {
      let sent: string | undefined;
      await mockClient(page);
      await page.route('**/api/auth/sign-in/email', async (route) => {
        const body = route.request().postDataJSON() as { oauth_query?: string };
        sent = body.oauth_query;
        delete body.oauth_query;
        await route.continue({ postData: JSON.stringify(body) });
      });
      await browser.goto(page, `/oauth/consent?${signedQuery()}`);
      await expectPage(signInScreen(page)).toBeVisible();
      await signInWithEmail(page, g.admin.email);
      await expectPage(page.getByRole('heading', { level: 1, name: /^Acceptance connector wants to use your / })).toBeVisible();
      assert.match(String(sent), /sig=acceptance-signature/);
      const url = new URL(page.url());
      assert.equal(url.pathname, '/oauth/consent');
      assert.equal(url.searchParams.get('sig'), 'acceptance-signature');
      assert.equal(url.searchParams.get('client_id'), 'mcp-acceptance');
    }),
  );

  g.test('A5', 'SC-50 a sign-in error on the consent address still shows its message', async () =>
    g.withPage(null, async (page) => {
      await browser.goto(page, `/oauth/consent?${signedQuery('&error=access_denied')}`);
      await expectPage(signInScreen(page)).toBeVisible();
      await expectPage(page.getByText(/Microsoft sign-in was cancelled/)).toBeVisible();
    }),
  );
}
