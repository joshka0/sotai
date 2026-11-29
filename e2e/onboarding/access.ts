// An instance with spaces and people: landing, waiting, instance-wide reads, deactivation.

import assert from 'node:assert/strict';
import { z } from 'zod';
import type { Page } from '@playwright/test';
import { Actor, PASSWORD, createSpace, instanceWide, grant, tree, flatten } from './api.ts';
import { visibleText } from './browser.ts';
import { note, save, Prerequisite } from '../theme/evidence.ts';
import { Gate, CREATE_SPACE, startScreen, controlNames, noUnaskedTour } from './gate.ts';

export function access(g: Gate) {
  const { http, browser, stack, c, s, u } = g;
  // ---- An instance with spaces and people ----
  g.phase('populated', async () => {
    await g.fresh('populated');
    g.admin = await http.firstAdmin();
    await g.admin.json('/api/admin/assistant/runtime', 'PUT', { runtime: 'cursor' });
    s.closed = await createSpace(g.admin, 'Gate closed space');
    s.open = await createSpace(g.admin, 'Gate open space');
    s.empty = await createSpace(g.admin, 'Gate empty space');
    s.table = z
      .object({ id: z.string() })
      .passthrough()
      .parse(
        await g.admin.json('/api/pages', 'POST', {
          parent: s.closed,
          title: 'Gate table',
          kind: 'table',
          columns: [{ id: 'name', name: 'Name', type: 'text' }],
        }),
      ).id;
    await g.admin.json(`/api/tables/${s.table}/rows`, 'POST', { rows: [{ name: 'Gate row' }] });
    await g.admin.json('/api/pages', 'POST', { parent: s.closed, title: 'Gate doc' });

    const folder = z
      .object({ id: z.string() })
      .passthrough()
      .parse(await g.admin.json('/api/folders', 'POST', { parent: s.closed, name: 'Gate empty folder' }));

    const node = flatten(await tree(g.admin, s.closed)).find((n) => n.id === folder.id || n.title === 'Gate empty folder');
    assert.ok(node?.path, 'the new folder is in the tree');
    s.folder = node.path.replace(/\/$/, '');
    u.waitA = await g.inviteUser('waiting.one@example.com');
    u.waitB = await g.inviteUser('waiting.two@example.com');
    save(c.folder, 'populated.json', { spaces: s });
  });
  const names = () => ['Gate closed space', 'Gate open space', 'Gate empty space', 'Gate second open space'];

  async function noSpace(page: Page) {
    await browser.goto(page, '/');
    await page.getByTestId('no-space').waitFor({ timeout: 10_000 });
  }

  for (const who of ['waitA', 'waitB'])
    g.test('I3', `${who} who reads no space lands on the ask-your-admin page`, () =>
      g.withPage(u[who], async (page) => {
        const failures: string[] = [];
        page.on('response', (r) => {
          if (r.url().startsWith(stack.base) && r.status() >= 400 && r.request().resourceType() !== 'document')
            failures.push(`${r.request().method()} ${new URL(r.url()).pathname} ${r.status()}`);
        });
        await noSpace(page);
        await browser.shot(page, `no-space-${who}`);
        const text = await visibleText(page);

        for (const name of names()) assert.ok(!text.includes(name), `the page names the space ${name}`);
        const controls = await controlNames(page.getByTestId('no-space'));
        note(`controls: ${JSON.stringify(controls)}`);
        const actions = page.getByTestId('no-space').locator('button:visible, a[href]:visible');

        for (let i = 0; i < controls.length; i++) {
          const action = actions.nth(i);

          if ((await action.innerText().catch(() => '')).trim() === 'Sign out') continue;
          await action.click().catch((error) => failures.push(`action ${i}: ${String(error).slice(0, 80)}`));
          await page.waitForTimeout(800);

          if (new URL(page.url()).pathname !== '/') await noSpace(page);
        }

        assert.deepEqual(failures, [], 'an action on the page returns 4xx');
        await page.getByTestId('no-space').getByRole('button', { name: 'Sign out', exact: true }).click();
        await page.getByRole('button', { name: 'Sign in with Microsoft', exact: true }).waitFor({ timeout: 10_000 }); // Microsoft is on in this instance: its button is the sign-in screen's primary action
        const state = await new Actor(http, u[who].cookie, u[who].email).state();
        assert.equal(state.user, null, 'Sign out did not end the session');
        u[who] = new Actor(http, http.cookieOf((await http.signIn(u[who].email)).headers), u[who].email, u[who].id);
      }),
    );
  g.test('X2', 'ask-your-admin page opens with focus on its heading', () =>
    g.withPage(u.waitA, async (page) => {
      await noSpace(page);
      const focused = await browser.focusOnHeading(page);
      note(`focus: ${focused}`);
      assert.match(focused, /^H1:/);
    }),
  );
  g.screenChecks('ask-your-admin page', noSpace, () => u.waitA);
  g.test('I4', 'added to a space while waiting: reload lands on that space home', async () => {
    const page = await browser.page(u.waitA);

    try {
      await noSpace(page).catch(() => note('the ask-your-admin page was not shown; checking the landing only'));
      await grant(g.admin, s.closed, u.waitA.id, 'viewer');
      await page.goto(browser.url('/'));
      await browser.onSpaceHome(page, s.closed);
    } finally {
      await page.context().close();
    }
  });
  g.test('I4', 'a space made instance-wide while waiting: reload lands on that space home', async () => {
    const page = await browser.page(u.waitB);

    try {
      await noSpace(page).catch(() => note('the ask-your-admin page was not shown; checking the landing only'));
      await instanceWide(g.admin, s.open);
      await page.goto(browser.url('/'));
      await browser.onSpaceHome(page, s.open);
    } finally {
      await page.context().close();
    }
  });

  async function viewerOfOpen(actor: Actor, label: string) {
    await g.ensureOpen();
    const spaces = await actor.spaces();
    note(`${label}: ${JSON.stringify(spaces.map((x) => [x.slug, x.myRole]))}`);

    for (const slug of [s.open, s.open2]) assert.equal(spaces.find((x) => x.slug === slug)?.myRole, 'viewer', `${label} does not read ${slug} as a viewer`);
  }

  g.test('I7', 'invite acceptance asks no theme and the account starts on System', async () => {
    await g.ensureOpen();
    const token = await http.invite(g.admin, 'invited.person@example.com');
    const page = await browser.page(null, 'dark');

    try {
      await browser.goto(page, `/invite/${token}`);
      await page.getByLabel('Name', { exact: true }).waitFor();

      const themeControls =
        (await page.getByRole('group', { name: 'Choose a theme' }).count()) +
        (await page
          .locator('form')
          .getByRole('button', { name: /^(Light|Dark|System)$/ })
          .count()) +
        (await page
          .locator('form')
          .getByRole('radio', { name: /^(Light|Dark|System)$/ })
          .count());

      await page.getByLabel('Name', { exact: true }).fill('Invited Person');
      await page.getByLabel('Username (@…)', { exact: true }).fill('invitedperson');
      await page.getByLabel('Password (at least 8 characters)', { exact: true }).fill(PASSWORD);
      const enabled = await page.getByRole('button', { name: 'Accept and sign in', exact: true }).isEnabled();
      note(`theme controls: ${themeControls}; submit enabled before any theme choice: ${enabled}`);
      assert.equal(themeControls, 0, 'the acceptance form asks for a theme');
      assert.ok(enabled, 'sign-up is blocked until a theme is chosen');
      await page.getByRole('button', { name: 'Accept and sign in', exact: true }).click();
      await page.waitForURL((url) => !url.pathname.startsWith('/invite/'), { timeout: 20_000 });
      u.invited = new Actor(http, (await page.context().cookies(stack.base)).map((k) => `${k.name}=${k.value}`).join('; '), 'invited.person@example.com');
      u.invited.id = await http.userId(g.admin, u.invited.email);
      await page.waitForLoadState('networkidle').catch(() => undefined);

      const theme = await page.evaluate(() => ({
        stored: localStorage.getItem('sotai:theme'),
        attribute: document.documentElement.getAttribute('data-theme'),
      }));

      note(`theme after sign-up: ${JSON.stringify(theme)}`);
      assert.ok(theme.stored === null || JSON.parse(theme.stored) === 'system', 'the new account does not start on the System theme');
      assert.equal(theme.attribute, null, 'the new account forces a theme instead of System');
      await noUnaskedTour(page);
    } finally {
      await page.context().close();
    }
  });
  g.test('H1', 'invite acceptance and first visit open no tour', async () =>
    g.withPage(u.invited ?? (await g.inviteUser('first.visit@example.com')), async (page) => {
      await browser.goto(page, '/');
      await noUnaskedTour(page);
    }),
  );
  g.test('I5', 'invited user reads every instance-wide space as a viewer on first load', async () => {
    u.newcomer = await g.inviteUser('new.person@example.com');
    await viewerOfOpen(u.newcomer, 'invited');
  });
  g.test('I1', 'invited user opens / and lands on a space home', () =>
    g.withPage(u.newcomer, async (page) => {
      await browser.goto(page, '/');
      await browser.onSpaceHome(page);
    }),
  );
  g.test('H1', 'OIDC first sign-in opens no tour', async () => {
    c.oidc.as('oidc.person@example.com', 'OIDC Person');
    const page = await browser.page(null);

    try {
      const cookie = await browser.oidc(page);
      note(`token requests: ${c.oidc.state.tokenRequests}`);
      const actor = new Actor(http, cookie, 'oidc.person@example.com');
      actor.id = await http.userId(g.admin, actor.email);
      u.oidc = actor;
      await noUnaskedTour(page);
    } finally {
      await page.context().close();
    }
  });
  g.test('I5', 'OIDC user reads every instance-wide space as a viewer on first load', async () => {
    if (!u.oidc) throw new Prerequisite('OIDC first sign-in created no account');
    await viewerOfOpen(u.oidc, 'oidc');
  });
  g.test('I1', 'OIDC user opens / and lands on a space home', () =>
    g.withPage(u.oidc, async (page) => {
      await browser.goto(page, '/');
      await browser.onSpaceHome(page);
    }),
  );
  g.test('I1', 'explicit member opens / and lands on a space home', async () => {
    u.member = await g.inviteUser('member.person@example.com', [{ node: s.closed, role: 'editor' }]);
    await grant(g.admin, s.empty, u.member.id, 'editor');
    await g.withPage(u.member, async (page) => {
      await browser.goto(page, '/');
      await browser.onSpaceHome(page);
    });
  });

  for (const who of ['member', 'oidc', 'waitA'])
    g.test('I2', `${who} (not a space creator) sees no create-space control`, () =>
      g.withPage(u[who], async (page) => {
        for (const route of ['/', '/welcome']) {
          await browser.goto(page, route);
          await page.waitForTimeout(1500);
          const controls = await controlNames(page.locator('body'));
          note(`${route}: ${JSON.stringify(controls).slice(0, 600)}`);
          assert.equal(await startScreen(page).count(), 0, `${route} shows the start screen`);
          assert.deepEqual(
            controls.filter((n) => CREATE_SPACE.test(n) || /^(Skip|Start blank|Use a template|Import from Confluence)$/.test(n)),
            [],
            `${route} offers a create-space control`,
          );
        }
      }),
    );

  for (const how of ['admin', 'SCIM'] as const)
    g.test('I6', `a user deactivated by ${how} cannot read an instance-wide space`, async () => {
      let actor: Actor;

      if (how === 'admin') actor = await g.inviteUser('disabled.person@example.com');
      else {
        c.oidc.as('scim.person@example.com', 'SCIM Person');
        const page = await browser.page(null);

        try {
          actor = new Actor(http, await browser.oidc(page), 'scim.person@example.com');
        } finally {
          await page.context().close();
        }

        actor.id = await http.userId(g.admin, actor.email);
      }

      await g.ensureOpen();
      assert.equal((await actor.raw(`/api/spaces/${s.open}/tree`)).status, 200, 'control: the active user reads the instance-wide space');

      if (how === 'admin') await g.admin.json(`/api/users/${actor.id}`, 'PATCH', { disabled: true });
      else {
        const r = await http.scimDeactivate(actor.id);
        assert.equal(r.status, 200, `SCIM deactivation returned ${r.status}`);
      }

      const tree = await actor.raw(`/api/spaces/${s.open}/tree`);
      const list = await actor.raw('/api/spaces');
      note(`after deactivation: tree ${tree.status}, spaces ${list.status} ${list.text.slice(0, 200)}`);
      assert.notEqual(tree.status, 200, 'the deactivated session still reads the space');
      assert.ok(list.status !== 200 || !list.text.includes(`"${s.open}"`), 'the deactivated session still lists the space');

      if (how === 'admin') assert.notEqual((await http.signIn(actor.email)).status, 200, 'the disabled user signs in again');
    });
}
