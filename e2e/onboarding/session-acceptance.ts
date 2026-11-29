import assert from 'node:assert/strict';
import { expect as expectPage, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor, createSpace } from './api.ts';
import { Gate } from './gate.ts';
import { followDocumentLink } from './root-observation.ts';
import { save } from '../theme/evidence.ts';
import { memoryFaults, unsyncedEdit } from './session-memory-fixture.ts';
import { signInScreen, signInWithEmail } from './sign-in.ts';

declare global {
  interface Window {
    __releaseEventClose: () => void;
  }
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'User menu', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
}

async function login(page: Page, email: string) {
  await signInWithEmail(page, email);
}

export function sessionAcceptance(g: Gate) {
  const { browser, http } = g;
  let space: string;
  let secondSpace: string;
  let pageId: string;
  let widgetPage: string;
  let boardPage: string;
  let invite: string;
  let other: Actor;
  const path = () => `/s/${space}/p/${pageId}`;

  async function freshActor(actor = g.admin) {
    const reply = await http.signIn(actor.email);
    assert.equal(reply.status, 200);

    return new Actor(http, http.cookieOf(reply.headers), actor.email, actor.id);
  }

  g.phase('Foldkit session acceptance', async () => {
    await g.fresh('foldkit-session');
    g.admin = await http.firstAdmin();
    space = await createSpace(g.admin, 'Session workspace');
    secondSpace = await createSpace(g.admin, 'Other workspace');
    pageId = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: space, title: 'Session document' })).id);
    widgetPage = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: space, title: 'Widget document' })).id);
    await g.admin.json(`/api/pages/${pageId}`, 'PUT', { markdown: '# Session document\n\nPrivate session sentinel.\n' });
    await g.admin.json(`/api/pages/${widgetPage}`, 'PUT', { markdown: '# Widget document\n\n<div><strong>Widget sentinel</strong></div>\n' });
    boardPage = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: space, title: 'Session board', kind: 'board' })).id);
    invite = await http.invite(g.admin, 'session.invited@example.com');
    other = await http.accept(g.admin, 'session.other@example.com', [{ node: secondSpace, role: 'editor' }]);
  });

  g.test('A5', 'S3A2-01/02/06 one held auth read keeps private content and events closed', async () =>
    g.withPage(await freshActor(), async (page) => {
      let release = () => {};

      const held = new Promise<void>((resolve) => {
        release = resolve;
      });

      let authReads = 0;
      let privateReads = 0;
      let events = 0;
      await page.route('**/api/auth/state', async (route) => {
        authReads++;
        await held;
        await route.continue();
      });
      page.on('request', (request) => {
        if (/\/api\/(?:spaces|pages|notifications)(?:\/|$)/.test(new URL(request.url()).pathname)) privateReads++;
      });
      page.on('websocket', (socket) => {
        if (new URL(socket.url()).pathname === '/events') events++;
      });

      try {
        await page.goto(browser.url(path()));
        await expectPage.poll(() => authReads).toBe(1);
        await expectPage(page.locator('[data-sotai-sidebar]')).toHaveCount(0);
        assert.equal(privateReads, 0);
        assert.equal(events, 0);
      } finally {
        release();
      }

      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
      assert.equal(authReads, 1);
      await expectPage.poll(() => events).toBe(1);
      await browser.shot(page, 'session-boot-gate');
    }),
  );

  g.test('A5', 'S3A2-07/12/45/55 login logout and another login keep URL state and remove old private content', async () =>
    g.withPage(null, async (page) => {
      await browser.goto(page, `${path()}?signin=1&keep=1#session-document`);
      await login(page, g.admin.email);
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
      assert.equal(new URL(page.url()).search, '?keep=1');
      assert.equal(new URL(page.url()).hash, '#session-document');
      await signOut(page);
      await expectPage(signInScreen(page)).toBeVisible();
      await expectPage(page.getByText('Private session sentinel.', { exact: true })).toHaveCount(0);
      await login(page, other.email);
      await expectPage(page.getByRole('button', { name: 'User menu', exact: true })).toBeVisible();
      await expectPage(page.getByText('Private session sentinel.', { exact: true })).toHaveCount(0);
      const state = await page.request.get(browser.url('/api/auth/state'));
      assert.equal((await state.json()).user.id, other.id);
      await browser.shot(page, 'session-user-switch');
    }),
  );

  g.test('A5', 'S3A2-34/42/45 expired server session withdraws the page on authoritative focus refresh', async () =>
    g.withPage(await freshActor(), async (page) => {
      await browser.goto(page, path());
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
      const result = await page.request.post(browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } });
      assert.equal(result.status(), 200);
      const state = await page.request.get(browser.url('/api/auth/state'));
      assert.equal((await state.json()).user, null);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await expectPage(signInScreen(page)).toBeVisible();
      await expectPage(page.locator('.sotai-markdown')).toHaveCount(0);
      await browser.shot(page, 'session-expired');
    }),
  );

  g.test('A5', 'S3A2-61/62/63 one events connection survives private navigation and closes on logout', async () =>
    g.withPage(await freshActor(), async (page) => {
      let opened = 0;
      let closed = 0;
      const active = new Set<object>();
      page.on('websocket', (socket) => {
        if (new URL(socket.url()).pathname !== '/events') return;
        opened++;
        active.add(socket);
        socket.on('close', () => {
          closed++;
          active.delete(socket);
        });
      });
      await browser.goto(page, path());
      await expectPage.poll(() => active.size).toBe(1);

      for (const route of ['/trash', `/s/${secondSpace}`, path()]) {
        await (await followDocumentLink(page, route)).click();
        await page.waitForURL((url) => url.pathname === route);
        await expectPage(page.getByRole('main').first()).toBeVisible();
        assert.equal(opened, 1);
        assert.equal(active.size, 1);
      }

      await signOut(page);
      await expectPage.poll(() => active.size).toBe(0);
      assert.equal(closed, 1);
      save(g.c.folder, 'session-events.json', { opened, closed, active: active.size });
      await browser.shot(page, 'session-events-closed');
    }),
  );

  g.test('A5', 'S3A2-48/49/54 old real-server read cannot publish after logout and user switch', async () =>
    g.withPage(await freshActor(), async (page) => {
      let release = () => {};

      let arrived = false;

      const held = new Promise<void>((resolve) => {
        release = resolve;
      });

      await page.route('**/api/trash*', async (route) => {
        if (arrived) {
          await route.continue();

          return;
        }

        const response = await route.fetch();
        arrived = true;
        await held;
        await route.fulfill({ response }).catch(() => {});
      });
      await page.goto(browser.url('/trash'));
      await expectPage.poll(() => arrived).toBe(true);
      const result = await page.request.post(browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } });
      assert.equal(result.status(), 200);

      try {
        await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        await expectPage(signInScreen(page)).toBeVisible();
        await login(page, other.email);
        await expectPage(page.getByRole('heading', { name: 'Trash', exact: true })).toBeVisible();
      } finally {
        release();
      }

      await expectPage(page.getByRole('heading', { name: 'Application Crash' })).toHaveCount(0);
      const state = await page.request.get(browser.url('/api/auth/state'));
      assert.equal((await state.json()).user.id, other.id);
      await browser.shot(page, 'session-old-read-rejected');
    }),
  );

  g.test('A5', 'S3A2-24 invite sign-out uses retirement and preserves the public invite destination', async () =>
    g.withPage(await freshActor(), async (page) => {
      let events = 0;
      page.on('websocket', (socket) => {
        if (new URL(socket.url()).pathname === '/events') events++;
      });
      await browser.goto(page, `/invite/${invite}`);
      await expectPage(page.getByText('This invite is for a new account. Sign out to accept it.')).toBeVisible();
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expectPage(page.getByRole('button', { name: 'Accept and sign in', exact: true })).toBeVisible();
      assert.equal(new URL(page.url()).pathname, `/invite/${invite}`);
      assert.equal(events, 0);
      const state = await page.request.get(browser.url('/api/auth/state'));
      assert.equal((await state.json()).user, null);
      await browser.shot(page, 'session-invite-signout');
    }),
  );

  g.test('A5', 'S3A2-40 private board load 401 retires its originating session', async () =>
    g.withPage(await freshActor(), async (page) => {
      let reads = 0;
      let boardStatus = 0;
      await page.route(`**/api/pages/${boardPage}`, async (route) => {
        if (route.request().method() !== 'GET') {
          await route.continue();

          return;
        }

        reads++;

        if (reads === 2) {
          const result = await page.request.post(browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } });
          assert.equal(result.status(), 200);
          const response = await route.fetch();
          boardStatus = response.status();
          await route.fulfill({ response });

          return;
        }

        await route.continue();
      });
      await page.goto(browser.url(`/s/${space}/p/${boardPage}`));
      await expectPage.poll(() => reads).toBeGreaterThanOrEqual(2);
      await expectPage(signInScreen(page)).toBeVisible();
      assert.equal(boardStatus, 401);
      await browser.shot(page, 'session-board-401');
    }),
  );

  g.test('A5', 'S3A2-53/55 a failed sign-out re-reads real server state and restores a fresh same-account session', async () =>
    g.withPage(await freshActor(), async (page) => {
      let signOuts = 0;
      let reads = 0;
      page.on('request', (request) => {
        if (new URL(request.url()).pathname === '/api/auth/state') reads++;
      });
      await browser.goto(page, path());
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
      await page.route('**/api/auth/sign-out', async (route) => {
        signOuts++;
        await route.abort('failed');
      });
      await signOut(page);
      await expectPage.poll(() => reads).toBeGreaterThanOrEqual(2);
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
      await expectPage(signInScreen(page)).toHaveCount(0);
      assert.equal(signOuts, 1);
      const state = await page.request.get(browser.url('/api/auth/state'));
      assert.equal((await state.json()).user.id, g.admin.id);
      await browser.shot(page, 'session-signout-failed-reread');
    }),
  );

  g.test('A5', 'S3A2-121/123/124/127 pending socket close shows Retry and forbids premature sign-out', async () =>
    g.withPage(await freshActor(), async (page) => {
      let signOuts = 0;
      page.on('request', (request) => {
        if (new URL(request.url()).pathname === '/api/auth/sign-out') signOuts++;
      });
      await browser.goto(page, path());
      await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
      await page.evaluate(() => {
        const close = WebSocket.prototype.close;
        WebSocket.prototype.close = function (code?: number, reason?: string) {
          if (new URL(this.url).pathname === '/events') {
            window.__releaseEventClose = () => close.call(this, code, reason);

            return;
          }

          close.call(this, code, reason);
        };
      });
      await signOut(page);
      await expectPage(page.getByRole('alert').filter({ hasText: 'Sign-out could not finish safely.' })).toBeVisible({ timeout: 25_000 });
      assert.equal(signOuts, 0);
      await expectPage(page.getByRole('button', { name: 'Discard and sign out', exact: true })).toHaveCount(0);
      await expectPage(page.getByRole('button', { name: 'Reload', exact: true })).toHaveCount(0);
      await browser.shot(page, 'session-close-pending');
      await page.evaluate(() => window.__releaseEventClose());
      await page.getByRole('button', { name: 'Retry', exact: true }).click();
      await expectPage(signInScreen(page)).toBeVisible({ timeout: 25_000 });
      assert.equal(signOuts, 1);
    }),
  );

  for (const action of ['retry', 'discard'] as const)
    g.test('A5', `S3A2-130/132/134/135 real memory-only edits show ${action} recovery`, async () =>
      g.withPage(await freshActor(), async (page) => {
        await memoryFaults(page);
        await browser.goto(page, path());
        await expectPage(page.locator('.sotai-markdown').first()).toContainText('Private session sentinel.');
        const marker = `memory-${action}-sentinel`;
        await unsyncedEdit(page, marker);
        const before = await g.admin.json(`/api/pages/${pageId}`);
        assert.ok(!String(before.markdown).includes(marker), 'the memory-only edit must not already be saved on the server');
        save(
          g.c.folder,
          `session-memory-${action}-prerequisites.json`,
          await page.evaluate(() => ({
            storageFailures: window.__sessionAcceptance.storageFailures,
            blockedRoomAttempts: window.__sessionAcceptance.blockedRooms,
            rooms: window.__sessionAcceptance.sockets
              .filter((socket) => new URL(socket.url).pathname.startsWith('/collab/'))
              .map((socket) => ({ path: new URL(socket.url).pathname, readyState: socket.readyState })),
          })),
        );
        await signOut(page);
        const alert = page.getByRole('alert').filter({ hasText: 'Unsynced changes are only in this tab.' });
        await expectPage(alert).toBeVisible({ timeout: 45_000 });
        await expectPage(page.getByRole('button', { name: 'Reload', exact: true })).toHaveCount(0);
        await browser.shot(page, `session-memory-${action}`);

        if (action === 'retry') {
          await page.evaluate(() => window.__sessionAcceptance.restore());
          await page.getByRole('button', { name: 'Retry', exact: true }).click();
          await expectPage(signInScreen(page)).toBeVisible({ timeout: 45_000 });
          const saved = await g.admin.json(`/api/pages/${pageId}`);
          assert.ok(String(saved.markdown).includes('memory-retry-sentinel'));
        } else {
          await page.getByRole('button', { name: 'Discard and sign out', exact: true }).click();
          const dialog = page.getByRole('alertdialog', { name: 'Discard and sign out', exact: true });
          await expectPage(dialog).toContainText('1 page');
          await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
          await expectPage(alert).toBeVisible();
          await page.getByRole('button', { name: 'Discard and sign out', exact: true }).click();
          await dialog.getByRole('button', { name: 'Discard and sign out', exact: true }).click();
          await expectPage(signInScreen(page)).toBeVisible({ timeout: 45_000 });
          const saved = await g.admin.json(`/api/pages/${pageId}`);
          assert.ok(!String(saved.markdown).includes('memory-discard-sentinel'));
        }

        await browser.shot(page, `session-memory-${action}-finished`);
      }),
    );

  g.notRun(
    'A5',
    'S3A2-126/128/129 failed widget unmount offers Reload after sign-out and retained storage settle',
    'G2-10: the DOM removal fault does not prove rejection of the tracked widget unmount. React routes commit errors through onUncaughtError. Run this case only after a browser fixture proves that release rejects; retain all Reload assertions.',
    async () =>
      g.withPage(await freshActor(), async (page) => {
        await browser.goto(page, `/s/${space}/p/${widgetPage}`);
        await page.getByRole('radio', { name: 'Live edit', exact: true }).click();
        await expectPage(page.locator('.cm-md-htmlblock__host').first()).toBeVisible();
        await page.evaluate(() => {
          const remove = Node.prototype.removeChild;
          let failed = false;
          Node.prototype.removeChild = function <T extends Node>(child: T): T {
            if (!failed && this instanceof HTMLElement && this.classList.contains('cm-md-htmlblock__host')) {
              failed = true;
              throw new Error('Injected widget unmount failure');
            }

            remove.call(this, child);

            return child;
          };
        });
        const before = await page.evaluate(() => performance.timeOrigin);
        await signOut(page);
        await expectPage(page.getByRole('alert').filter({ hasText: 'The old session could not close.' })).toBeVisible({ timeout: 30_000 });
        await expectPage(page.getByRole('button', { name: 'Discard and sign out', exact: true })).toHaveCount(0);
        const state = await page.request.get(browser.url('/api/auth/state'));
        assert.equal((await state.json()).user, null);
        await browser.shot(page, 'session-widget-reload');
        await page.getByRole('button', { name: 'Reload', exact: true }).click();
        await expectPage(signInScreen(page)).toBeVisible();
        assert.notEqual(await page.evaluate(() => performance.timeOrigin), before);
      }),
  );
}
