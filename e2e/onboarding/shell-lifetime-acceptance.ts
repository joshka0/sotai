import assert from 'node:assert/strict';
import { expect as check } from '@playwright/test';
import { z } from 'zod';
import { Actor } from './api.ts';
import { Gate } from './gate.ts';
import { note, save } from '../theme/evidence.ts';
import { navigate, openShell, shellPath, type ShellFixture } from './shell-acceptance.ts';
import { signInScreen } from './sign-in.ts';

declare global {
  interface Window {
    __shellWithdrawal: { records: { hidden: boolean; title: string }[]; oldShell: HTMLElement };
  }
}

export function shellLifetimeAcceptance(g: Gate, fixture: () => ShellFixture) {
  for (const kind of ['page', 'board', 'table'] as const)
    g.test('A5', `S3B-79/80/81/82/83/84/85/86/87 one presence projection for ${kind} and duplicate signed-in tabs`, async () => {
      const f = fixture();
      const id = f[kind];
      const context = await g.browser.context(g.admin, 'dark');
      const peerContext = await g.browser.context(f.peer);
      const first = await context.newPage();
      const duplicate = await context.newPage();
      const peer = await peerContext.newPage();

      try {
        for (const page of [first, duplicate, peer]) {
          await g.browser.goto(page, shellPath(f, id));
          await check(page.locator('[data-sotai-shell]')).toBeVisible();
        }

        const presence = first.locator('header').getByRole('button', { name: /2 people here now/ });
        await check(presence).toBeVisible();
        await presence.hover();
        const panel = first.locator('[data-sotai-shell] ul').filter({ hasText: 'shell peer' });
        await check(panel).toBeVisible();
        await check(panel).toContainText('Gate Admin');
        await check(panel).toContainText('you');
        await check(panel).toContainText('@shellpeer');
        await panel.hover();
        await check(panel).toBeVisible();
        await first.keyboard.press('Escape');
        await check(panel).toHaveCount(0);
        await presence.focus();
        await check(panel).toBeVisible();
        const box = await panel.boundingBox();
        assert.ok(box);
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900);
        await first.setViewportSize({ width: 900, height: 600 });
        await check(panel).toHaveCount(0);
        await navigate(first, shellPath(f, f.next));
        await check(
          first.locator('header').getByRole('button', { name: /people here now/ }),
          `first, alone on the next page after navigating away from ${kind} ${id}, still shows a presence list`,
        ).toHaveCount(0);
        // A closed socket removes its awareness at once (y-websocket server closeConn). A tab killed without a close frame is dropped by the server's 30 s ping, or by the 30 s awareness timeout (y-protocols outdatedTimeout, checked every 3 s): 40 s covers both.
        await duplicate.close();
        await check(
          peer.locator('header').getByRole('button', { name: /people here now/ }),
          `peer, alone on ${kind} ${id} after the duplicate tab closed and first left, still shows a presence list`,
        ).toHaveCount(0, { timeout: 40_000 });
        await g.browser.shot(first, `shell-presence-${kind}`);
      } finally {
        await context.close();
        await peerContext.close();
      }
    });

  g.test('A5', 'S3B-19/80/81/85 anonymous tabs stay distinct and a short phone viewport scrolls the presence panel', async () => {
    // A shared document is static Markdown with no collab room (SharedPageView.tsx), so its guests are never present. A shared board joins
    // the room with an anonymous identity (boardCollab.ts), so the guests here open a board share and the owner opens the same board.
    const f = fixture();
    const token = z.string().parse((await g.admin.json(`/api/nodes/${f.board}/share-links`, 'POST', {})).token);
    const guests = await g.browser.context(null);
    const owner = await g.browser.page(g.admin, 'dark', 'phone');

    try {
      await g.browser.goto(owner, shellPath(f, f.board));
      await check(owner.locator('[data-sotai-shell]')).toBeVisible();

      for (let n = 0; n < 3; n++) {
        const page = await guests.newPage();
        await g.browser.goto(page, `/share/${token}`);
      }

      const trigger = owner.locator('header').getByRole('button', { name: /4 people here now/ });
      await check(trigger).toBeVisible({ timeout: 20_000 });
      await owner.setViewportSize({ width: 390, height: 180 });
      await trigger.click();
      const list = owner.locator('[data-sotai-shell] ul').filter({ hasText: 'Gate Admin' });
      await check(list).toBeVisible();
      await check(list.locator('li')).toHaveCount(4);
      assert.equal(await list.evaluate((el) => el.scrollHeight > el.clientHeight), true);
      await list.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await check(list.locator('li').last()).toBeInViewport();
      const box = await list.boundingBox();
      assert.ok(box && box.y >= 0 && box.y + box.height <= 180);
      await g.browser.shot(owner, 'shell-presence-short-phone');
    } finally {
      await guests.close();
      await owner.context().close();
    }
  });

  for (const mode of ['logout', '401', 'replacement'] as const)
    g.test('A5', `S3B-04/05/09/41/42/50/68/77/86/91/102 synchronous private shell withdrawal on ${mode}`, async () => {
      const f = fixture();
      const login = await g.http.signIn(g.admin.email);
      assert.equal(login.status, 200);
      const actor = new Actor(g.http, g.http.cookieOf(login.headers), g.admin.email, g.admin.id);
      await g.withPage(actor, async (page) => {
        await openShell(g, page, f);
        const oldTitle = await page.locator('header nav').innerText();
        const oldDocument = await page.title();
        await page.evaluate(() => {
          const records: { hidden: boolean; title: string }[] = [];
          const shell = document.querySelector('[data-sotai-shell]');

          if (!(shell instanceof HTMLElement)) throw new Error('native frame prerequisite');
          const sample = () => records.push({ hidden: shell.hasAttribute('hidden') || !shell.isConnected, title: document.title });
          window.addEventListener('sotai:unauthorized', sample);
          const observer = new MutationObserver(sample);
          observer.observe(shell, { attributes: true, attributeFilter: ['hidden'] });
          Object.defineProperty(window, '__shellWithdrawal', { value: { records, oldShell: shell }, configurable: true });
        });

        if (mode === 'logout') {
          await page.getByRole('button', { name: 'User menu', exact: true }).click();
          await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
        } else if (mode === '401') {
          const result = await page.request.post(g.browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } });
          assert.equal(result.status(), 200);

          // A private request from the still-open page must carry its real stamp.
          // The page may notice the sign-out by itself and withdraw before this click: the control is then gone, which is the outcome under test.
          const offered = await page
            .getByRole('button', { name: 'Search and jump to…', exact: true })
            .click({ timeout: 3000 })
            .then(
              () => true,
              () => false,
            );

          if (offered) await page.getByRole('dialog').getByRole('combobox').fill('expired-session-query');
          else note('the page withdrew before the search request was sent');
        } else {
          const fresh = await g.http.signIn(f.viewer.email);
          assert.equal(fresh.status, 200);
          await page.context().clearCookies();
          await page.context().addCookies(
            g.http
              .cookieOf(fresh.headers)
              .split('; ')
              .map((part) => {
                const i = part.indexOf('=');

                return { name: part.slice(0, i), value: part.slice(i + 1), url: g.stack.base };
              }),
          );
          await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        }

        await check
          .poll(() =>
            page.evaluate(() => {
              const observation = window.__shellWithdrawal;

              return observation.records.some((record: { hidden: boolean }) => record.hidden);
            }),
          )
          .toBe(true);
        const receipt: { hidden: boolean; title: string }[] = await page.evaluate(() => window.__shellWithdrawal.records);
        assert.ok(
          receipt.every((record) => record.hidden),
          'withdrawal exposed the old native frame',
        );
        assert.ok(
          receipt.filter((record) => record.hidden).every((record) => record.title !== oldDocument),
          'withdrawal retained the former document title',
        );

        if (mode === 'replacement') {
          await check(page.getByRole('button', { name: 'User menu', exact: true })).toBeVisible();
          await check(page.locator('header').getByTitle('Rename', { exact: true })).toHaveCount(0);
        } else await check(signInScreen(page)).toBeVisible();

        const oldHidden = await page.evaluate(() => {
          const old = window.__shellWithdrawal.oldShell;

          return !old.isConnected || old.hasAttribute('hidden');
        });

        assert.equal(oldHidden, true);
        save(g.c.folder, `shell-withdrawal-${mode}.json`, { records: receipt, oldTitle, oldDocument });
        await g.browser.shot(page, `shell-withdrawal-${mode}`);
      });
    });

  g.test('A5', 'S3B-02/03/04/10/50/90 native frame covers all space routes and stays absent on share, trash and admin', async () =>
    g.withPage(g.admin, async (page) => {
      const f = fixture();
      await openShell(g, page, f);

      for (const route of [`/s/${f.space}`, `/s/${f.space}/d/${f.folderPath}`, `/s/${f.space}/graph`, `/s/${f.space}/settings`, shellPath(f)]) {
        await navigate(page, route);
        await check(page.locator('[data-sotai-shell]')).toBeVisible();
        await check(page.locator('header')).toHaveCount(1);
        await check(page.locator('[data-sotai-sidebar]')).toHaveCount(1);
      }

      for (const route of [`/share/${f.share}`, '/trash', '/admin/access']) {
        await navigate(page, route);
        await check(page.locator('[data-sotai-shell]')).toHaveCount(0);
        await page.keyboard.press('ControlOrMeta+k');
        await check(page.getByRole('dialog').filter({ has: page.getByRole('combobox') })).toHaveCount(0);
      }

      await g.browser.shot(page, 'shell-non-space-route');
    }),
  );

  g.test('A5', 'S3B-103/104 built route chunks load on demand and a held module cannot mount after navigation', async () =>
    g.withPage(g.admin, async (page) => {
      const f = fixture();
      const requests: string[] = [];
      let release = () => {};

      let held = false;

      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });

      page.on('request', (r) => {
        if (r.resourceType() === 'script') requests.push(new URL(r.url()).pathname);
      });
      await page.route('**/assets/GraphPage-*.js', async (route) => {
        held = true;
        await barrier;
        await route.continue().catch(() => {});
      });

      try {
        await openShell(g, page, f);
        assert.ok(
          !requests.some((path) => /(?:GraphPage|SpaceSettingsPage|AccessAdmin|AssistantAnalytics)-/.test(path)),
          'unrelated route chunk loaded on page startup',
        );
        await navigate(page, `/s/${f.space}/graph`);
        await check.poll(() => held).toBe(true);
        await check(page.locator('[data-sotai-main]').getByText('Loading…', { exact: true })).toBeVisible();
        await navigate(page, shellPath(f));
        await check(page.locator('.sotai-editor__reading')).toBeVisible();
        release();
        await page.unrouteAll({ behavior: 'wait' });
        await check(page.locator('.sotai-editor__reading')).toBeVisible();
        await check(page.getByRole('heading', { name: 'Graph', exact: true })).toHaveCount(0);
        save(g.c.folder, 'shell-demand-chunks.json', { requests, held });
        await g.browser.shot(page, 'shell-lazy-retired-route');
      } finally {
        release();
      }
    }),
  );
}
