// Shared setup of the browser cases (ui-*.spec.ts): the real server, its people and the seeded audit rows, and the
// helpers that find controls by role and accessible name. The spec files name no UI toolkit; NAME is the one
// place that lists the accessible names this suite assumes (README.md, "UI selectors").
import assert from 'node:assert/strict';
import { test, expect, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { Stack, unique } from './harness.ts';
import { World, playwrightCookies, type Person } from './world.ts';

export const stack = new Stack('ui');

export const w = new World(stack);

export let admin2: Person;

export let viewer: Person;

export let spaceAdmin: Person;

/** The accessible names this spec assumes. One place to change if a build names a control differently. */
export const NAME = {
  nav: /^activity$/i,
  heading: /activity/i,
  person: /^(person|actor|user)\b/i,
  action: /^action\b/i,
  space: /^space\b/i,
  page: /^page( id)?$/i,
  from: /^from\b/i,
  to: /^to\b/i,
  next: /\bnext\b/i,
  csv: /csv/i,
  retry: /\b(retry|try again)\b/i,
  apply: /^(apply|filter|search)\b/i,
  empty: /\bno (matching|matches|results?|activity|events?|entries|rows)\b/i,
};

export const LISTING = '**/api/admin/activity?*';

export const LISTING_PLAIN = '**/api/admin/activity';

export const D = (iso: string) => new Date(iso);

export const control = (page: Page, key: 'person' | 'action' | 'space' | 'page' | 'from' | 'to') => page.getByLabel(NAME[key]).first();

export const exportControl = (page: Page) =>
  page
    .getByRole('link', { name: NAME.csv })
    .or(page.getByRole('button', { name: NAME.csv }))
    .first();

export const nextControl = (page: Page) =>
  page
    .getByRole('button', { name: NAME.next })
    .or(page.getByRole('link', { name: NAME.next }))
    .first();

export const allControls = (page: Page): [string, Locator][] => [
  ['person', control(page, 'person')],
  ['action', control(page, 'action')],
  ['space', control(page, 'space')],
  ['page', control(page, 'page')],
  ['from', control(page, 'from')],
  ['to', control(page, 'to')],
  ['next page', nextControl(page)],
  ['CSV export', exportControl(page)],
];

export async function signIn(context: BrowserContext, person: Person) {
  await context.clearCookies();
  await context.addCookies(playwrightCookies(person.cookie));
}

/** Sets one filter: a select by its option, any other control by typing, then Enter or an Apply button. */
export async function setFilter(page: Page, key: 'person' | 'action' | 'space' | 'page' | 'from' | 'to', value: string, optionLabel?: string) {
  const el = control(page, key);
  await el.scrollIntoViewIfNeeded();
  const tag = await el.evaluate((e) => e.tagName.toLowerCase());

  if (tag === 'select') {
    if (value === '') await el.selectOption({ index: 0 });
    // The product labels a person "name (email)", so a select is set by the option value (the user id); a label is only the fallback.
    else await el.selectOption({ value }).catch(() => el.selectOption({ label: optionLabel ?? value }));
  } else {
    await el.fill(value);

    if (value !== '' && optionLabel)
      await page
        .getByRole('option', { name: optionLabel })
        .first()
        .click({ timeout: 3000 })
        .catch(() => undefined);
    await el.press('Enter');
  }

  const apply = page.getByRole('button', { name: NAME.apply });

  if (await apply.count())
    await apply
      .first()
      .click()
      .catch(() => undefined);
}

/** The Activity list requests (not the CSV) that a page makes. */
export function recordListRequests(page: Page) {
  const urls: URL[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());

    if (u.pathname === '/api/admin/activity') urls.push(u);
  });

  return urls;
}

export async function openActivity(page: Page, context: BrowserContext, who: Person) {
  await signIn(context, who);
  await page.goto('/admin/activity');
  await expect(page.getByRole('heading', { name: NAME.heading }).first()).toBeVisible();
}

/** One-time-per-file hooks: the server, the people and the seeded rows exist before the first case of the file. */
export function setUpUiFixture() {
  test.beforeAll(async () => {
    test.setTimeout(900_000);
    // Playwright replaces its worker after a failed test: the server and these fixtures outlive the worker (harness.ts `session`).
    ({ viewer, spaceAdmin, admin2 } = await stack.session(w, async () => {
      await w.bootstrap();
      const viewer = await w.person('uiviewer');
      const spaceAdmin = await w.person('uispaceadmin');
      const admin2 = await w.otherAdmin('uiadmintwo');
      const space = await w.space(`Orchard ${unique()}`);
      await w.grant(space.id, viewer, 'viewer');
      await w.grant(space.id, spaceAdmin, 'manager');
      // Future times keep the seeded rows ahead of every row the run itself writes: the unfiltered first page is deterministic.
      const special = D('2031-01-01T00:00:00.000Z').getTime();
      const bulk = D('2030-01-01T00:00:00.000Z').getTime();
      await stack.auditMany([
        { actorId: null, action: 'gate.ui.guest', target: null, meta: null, at: new Date(special) },
        { actorId: viewer.id, action: 'gate.ui.person', target: 'person-row', meta: { note: 'plain note' }, at: new Date(special - 1000) },
        {
          actorId: viewer.id,
          action: 'gate.ui.xss',
          target: '<b id="xss-target">bold</b>',
          meta: { note: '<img src=x onerror="window.__xss=1">', other: '<script>window.__xss=2</script>' },
          at: new Date(special - 2000),
        },
        { actorId: viewer.id, action: 'gate.ui.slowa', target: 'slow-a-1', at: new Date(special - 3000) },
        { actorId: viewer.id, action: 'gate.ui.ghost', target: '01M0000000000000000GHOST00', meta: null, at: new Date(special - 4000) }, // a page id that no page has
      ]);
      await stack.auditMany(
        Array.from({ length: 130 }, (_, i) => ({
          actorId: i % 2 ? spaceAdmin.id : viewer.id,
          action: 'gate.ui.bulk',
          target: `bulk-${String(i).padStart(3, '0')}`,
          meta: { i },
          at: new Date(bulk - i * 60_000),
        })),
      );
      await stack.auditMany(
        ['2024-02-28T23:59:59.999Z', '2024-02-29T00:00:00.000Z', '2024-02-29T12:00:00.000Z', '2024-02-29T23:59:59.999Z', '2024-03-01T00:00:00.000Z'].map(
          (s) => ({ actorId: viewer.id, action: 'gate.ui.day', target: s, at: D(s) }),
        ),
      );

      return { viewer, spaceAdmin, admin2 };
    }));
  });
}
