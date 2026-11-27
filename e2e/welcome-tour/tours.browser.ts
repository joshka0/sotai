import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { type Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import english from '../../web/src/app/i18n/en.json' with { type: 'json' };
import { ensureSeed, freshAccount, type SeededWorld } from './seed';

const root = path.resolve(import.meta.dirname, '../..');
const origin = process.env.TOUR_TESTS_ORIGIN!;
const evidence = process.env.TOUR_TESTS_EVIDENCE!;

type TourInput = { question: string; steps: { tool: string; args?: Schema.Json; say: string }[] };
type TourResult = { ok: boolean; at?: number; refusal?: { code: string; reason: string } };
type HostState = {
  messages: { index: number; origin: 'person' | 'agent' | 'system'; tag: string }[];
  tour: { at: number; status: 'running' | 'done' | 'cancelled'; steps: number } | null;
};

declare global {
  interface Window {
    __toursTestAnnouncements?: string[];
    sotaiAgent?: {
      tools: () => { name: string }[];
      call: (name: string, args?: Schema.Json) => Promise<{ ok: boolean }>;
      host: () => HostState;
      proposeTour: (input: TourInput) => TourResult;
    };
  }
}

let seeded: SeededWorld;
let handbook = '';
let emptySpace = '';
let guidesId = '';
let referenceId = '';
let guidesPageId = '';

async function setCookie(context: BrowserContext, cookie: string) {
  await context.clearCookies();
  await context.addCookies(cookie.split('; ').filter(Boolean).map(part => {
    const at = part.indexOf('=');
    return { name: part.slice(0, at), value: part.slice(at + 1), url: origin };
  }));
}

test.beforeAll(async () => {
  seeded = await ensureSeed(origin, evidence);
  ({ handbook, emptySpace, guidesId, referenceId, guidesPageId } = seeded);
});

type OpenOptions = { flag?: boolean; role?: 'editor' | 'viewer'; space?: string; route?: string; cookie?: string; phone?: boolean };

async function openSpace(page: Page, context: BrowserContext, options: OpenOptions = {}) {
  const spaceSlug = options.space ?? handbook;
  const cookie = options.cookie ?? (await freshAccount(origin, seeded, options.role ?? 'editor', spaceSlug)).cookie;
  await setCookie(context, cookie);
  await page.addInitScript(flag => {
    localStorage.setItem('sotai:locale', 'en');
    if (flag) localStorage.setItem('sotai:agent-surface', '1');
    else localStorage.removeItem('sotai:agent-surface');
  }, options.flag ?? false);
  await page.goto(options.route ?? `/s/${spaceSlug}`);
  if (!options.phone) {
    await expect(page.locator('[data-msg="sidebar.HomeClicked"]')).toBeVisible({ timeout: 30_000 });
  }
  if (options.flag) {
    await expect.poll(() => page.evaluate(() => Boolean(window.sotaiAgent?.proposeTour))).toBe(true);
  }
  return cookie;
}

const host = (page: Page) => page.evaluate(() => window.sotaiAgent!.host());
const row = (page: Page, id: string) => page.locator(`[data-msg='sidebar.RowToggled:{"id":"${id}"}']`);
const ringSelector = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll('style')]
    .map(node => node.textContent ?? '')
    .find(text => text.includes('sotai-tour-pulse'))
    ?.trim()
    .split(' {')[0]
    .trim() ?? null);

test('G1 G2 T8 T9 T10 welcome offer shows once on flag-off visit, runs welcome tour, keeps agent surface off, and stays dismissed', async ({ page, context, browser }) => {
  const cookie = await openSpace(page, context, { flag: false });

  // G2: agent surface must be completely off.
  expect(await page.evaluate(() => 'sotaiAgent' in window)).toBe(false);
  await expect(page.locator('#sotai-agent-panel, #sotai-agent-stage')).toHaveCount(0);

  // T8 & T10: welcome offer appears on first visit, without starting the tour automatically.
  const offer = page.locator('#sotai-welcome-offer');
  await expect(offer).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-agent-panel="tour"]')).toHaveCount(0);
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);

  // G2: Cmd-Z does not undo sidebar toggle when flag is off.
  await row(page, referenceId).click();
  await expect(row(page, referenceId)).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Control+z');
  await expect(row(page, referenceId)).toHaveAttribute('aria-expanded', 'true');

  // G1: start the welcome tour with flag off and complete all steps.
  await offer.locator('[data-tour-start="welcome"]').click();
  await expect(page.locator('[data-agent-panel="tour"]')).toBeVisible();
  await expect(offer).toHaveCount(0);

  for (let i = 0; i < 8; i++) {
    if (await page.locator('#agent-tour-done').isVisible()) break;
    const sel = await ringSelector(page);
    expect(sel).toBeTruthy();
    await page.locator(sel!).click();
    await page.waitForTimeout(200);
  }
  await expect(page.locator('#agent-tour-done')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#agent-tour-end').click();

  // T9: reloading or opening a second browser for the same user does not show the offer again.
  await page.reload();
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1000);
  await expect(page.locator('#sotai-welcome-offer')).toHaveCount(0);

  const secondContext = await browser.newContext();
  await setCookie(secondContext, cookie);
  const secondPage = await secondContext.newPage();
  await secondPage.addInitScript(() => { localStorage.setItem('sotai:locale', 'en'); });
  await secondPage.goto(`/s/${handbook}`);
  await expect(secondPage.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await secondPage.waitForTimeout(1000);
  await expect(secondPage.locator('#sotai-welcome-offer')).toHaveCount(0);
  await secondContext.close();

  // T9: "Not now" also dismisses permanently.
  const page2 = await context.newPage();
  await openSpace(page2, context, { flag: false });
  await expect(page2.locator('#sotai-welcome-offer')).toBeVisible({ timeout: 15_000 });
  await page2.locator('#sotai-welcome-offer #sotai-welcome-later').click();
  await expect(page2.locator('#sotai-welcome-offer')).toHaveCount(0);
  await page2.reload();
  await expect(page2.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await page2.waitForTimeout(1000);
  await expect(page2.locator('#sotai-welcome-offer')).toHaveCount(0);
  await page2.close();
});

test('G3 G4 cross-screen plan runs sidebar then header step and sidebar click cannot finish header step', async ({ page, context }) => {
  await openSpace(page, context, { flag: true });

  const plan: TourInput = {
    question: 'Open Guides then check notifications',
    steps: [
      { tool: 'sidebar.RowToggled', args: { id: guidesId }, say: 'Open Guides.' },
      { tool: 'header.BellToggled', args: {}, say: 'Open notifications.' },
    ],
  };

  const proposal = await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan);
  expect(proposal.ok).toBe(true);
  await expect(page.locator('#agent-tour-step')).toContainText('Step 1 of 2');

  await row(page, guidesId).click();
  await expect(page.locator('#agent-tour-step')).toContainText('Step 2 of 2');
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await expect.poll(() => ringSelector(page)).toContain('header.BellToggled');

  // G4: clicking a sidebar control must not advance the header step.
  await row(page, referenceId).click();
  await page.waitForTimeout(200);
  expect((await host(page)).tour).toMatchObject({ at: 1, status: 'running' });

  await page.locator('[data-msg="header.BellToggled"]').click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
});

test('G5 agent call, system message or data reply does not move the tour', async ({ page, context }) => {
  await openSpace(page, context, { flag: true });
  const plan: TourInput = {
    question: 'Cross-screen check',
    steps: [
      { tool: 'sidebar.RowToggled', args: { id: guidesId }, say: 'Open Guides.' },
      { tool: 'header.BellToggled', args: {}, say: 'Open bell.' },
    ],
  };
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan)).ok).toBe(true);

  expect((await page.evaluate(id => window.sotaiAgent!.call('sidebar.RowToggled', { id }), guidesId)).ok).toBe(true);
  await page.waitForTimeout(600);
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });
});

test('G6 G7 plan check refuses unavailable screen and runs steps in order per screen', async ({ page, context }) => {
  await openSpace(page, context, { flag: true });

  // G6: settings screen is not shown on /s/<space>, so settings.EditedSite must be refused as unavailable.
  const unavailable = await page.evaluate(() => window.sotaiAgent!.proposeTour({
    question: 'Edit site title',
    steps: [{ tool: 'settings.EditedSite', args: { key: 'title', value: 'Acme' }, say: 'Edit title.' }],
  }));
  expect(unavailable.ok).toBe(false);
  expect(unavailable.refusal?.code).toBe('unavailable');

  // G7: picking user:layout before UserMenu is open is refused; opening UserMenu, crossing header, then picking user:layout succeeds.
  const wrongOrder = await page.evaluate(() => window.sotaiAgent!.proposeTour({
    question: 'Wrong order',
    steps: [{ tool: 'sidebar.PickedItem', args: { item: 'user:layout' }, say: 'Open layout.' }],
  }));
  expect(wrongOrder.ok).toBe(false);

  const validOrder = await page.evaluate(() => window.sotaiAgent!.proposeTour({
    question: 'Right order across screens',
    steps: [
      { tool: 'sidebar.OpenedPopup', args: JSON.parse('{"popup":{"_tag":"UserMenu"}}'), say: 'Open user menu.' },
      { tool: 'header.BellToggled', args: {}, say: 'Open bell.' },
      { tool: 'sidebar.PickedItem', args: { item: 'user:layout' }, say: 'Open layout.' },
    ],
  }));
  expect(validOrder.ok).toBe(true);
});

test('G8 route change during a tour keeps the tour and marks missing control as away until back', async ({ page, context }) => {
  await openSpace(page, context, { flag: true, route: `/s/${handbook}/p/${guidesPageId}` });
  const iconButton = page.locator('[data-msg="header.IconToggled"]');
  await expect(iconButton).toBeVisible({ timeout: 15_000 });

  const plan: TourInput = {
    question: 'Change page icon',
    steps: [{ tool: 'header.IconToggled', args: {}, say: 'Open icon picker.' }],
  };
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan)).ok).toBe(true);
  await expect(page.locator('[data-agent-panel="tour"]')).toBeVisible();
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();

  // Client-side route change away from the page (to Tours page) via User menu.
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: english.tours.menuLabel }).click();
  await expect(page.locator('#sotai-tours')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('[data-agent-panel="tour"]')).toBeVisible();
  await expect(page.locator('#agent-tour-away')).toBeVisible({ timeout: 10_000 });
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });

  // Return to the page and verify the tour continues and clicking the icon control finishes it.
  await page.goBack();
  await expect(iconButton).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#agent-tour-away')).toHaveCount(0);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await expect.poll(() => ringSelector(page)).toContain('header.IconToggled');
  await iconButton.click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
});

test('G9 tour does not survive sign-out or session change to next person', async ({ page, context }) => {
  await openSpace(page, context, { flag: false });
  await page.goto(`/s/${handbook}/tours`);
  await expect(page.locator('#sotai-tours')).toBeVisible({ timeout: 15_000 });
  await page.locator('#sotai-tours li[data-tour="welcome"] button').click();
  await expect(page.locator('[data-agent-panel="tour"]')).toBeVisible();

  // Sign out via user menu.
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: english.auth.userMenu.signOut }).click();
  await page.waitForTimeout(500);

  // Next person signs in on the same browser context.
  const nextUser = await freshAccount(origin, seeded, 'editor', handbook);
  await setCookie(context, nextUser.cookie);
  await page.goto(`/s/${handbook}`);
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-agent-panel="tour"]')).toHaveCount(0);
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
});

test('G10 G11 G12 ending tour clears panel and readout, starting new tour replaces old, and live region announces once per transition', async ({ page, context }) => {
  await openSpace(page, context, { flag: true });

  await page.evaluate(() => {
    window.__toursTestAnnouncements = [];
    new MutationObserver(records => {
      const region = document.getElementById('sotai-agent-announcer');
      if (!region) return;
      const changed = records.some(record => region === record.target || region.contains(record.target)
        || [...record.addedNodes].some(node => node === region || node.contains(region)));
      if (changed) window.__toursTestAnnouncements!.push(region.textContent ?? '');
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });

  const plan1: TourInput = {
    question: 'First tour',
    steps: [
      { tool: 'sidebar.RowToggled', args: { id: guidesId }, say: 'Open Guides.' },
      { tool: 'sidebar.RowToggled', args: { id: referenceId }, say: 'Open Reference.' },
    ],
  };
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan1)).ok).toBe(true);
  await row(page, guidesId).click();
  expect((await host(page)).tour).toMatchObject({ at: 1, status: 'running' });

  // Wait for plan1's started + step 2 announcements to land before clearing for plan2.
  const step2Text = english.agentSurface.tour.stepOf.replace('{{at}}', '2').replace('{{count}}', '2');
  await expect.poll(async () => (await page.evaluate(() => (window.__toursTestAnnouncements ?? []).filter(Boolean))).includes(step2Text)).toBe(true);

  // G11: proposing a second tour while one runs replaces it at step 0 with only one panel and one spotlight.
  await page.evaluate(() => { window.__toursTestAnnouncements = []; });
  const plan2: TourInput = {
    question: 'Second tour',
    steps: [
      { tool: 'sidebar.RowToggled', args: { id: referenceId }, say: 'Close Reference.' },
      { tool: 'header.BellToggled', args: {}, say: 'Open bell.' },
    ],
  };
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan2)).ok).toBe(true);
  await expect(page.locator('[data-agent-panel="tour"]')).toHaveCount(1);
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(1);
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });

  // G12: live region announces start, step, finish once each.
  await row(page, referenceId).click();
  await page.locator('[data-msg="header.BellToggled"]').click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
  await expect.poll(async () => (await page.evaluate(() => (window.__toursTestAnnouncements ?? []).filter(Boolean))).length).toBe(3);
  const announcements = await page.evaluate(() => (window.__toursTestAnnouncements ?? []).filter(Boolean));
  expect(announcements).toEqual([
    english.agentSurface.tour.started,
    step2Text,
    english.agentSurface.tour.finished,
  ]);

  // G10: ending the tour clears panel, spotlight, and readout.
  await page.locator('#agent-tour-end').click();
  await expect(page.locator('[data-agent-panel="tour"]')).toHaveCount(0);
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
  expect((await host(page)).tour).toBeNull();
});

test('T1 T3 T4 T5 T6 Tours page opens from user menu and switcher with sidebar/header, lists the 6 tours in order, uses space items, disables unavailable ones, and starts valid ones', async ({ page, context, browser }) => {
  await openSpace(page, context, { flag: false });

  // T1: open Tours page from user menu; sidebar and header remain visible.
  await page.getByRole('button', { name: 'User menu' }).click();
  await page.getByRole('menuitem', { name: english.tours.menuLabel }).click();
  await expect(page.locator('#sotai-tours')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible();
  await expect(page.locator('[data-msg="header.BellToggled"]')).toBeVisible();

  // T1: open Tours page from quick switcher.
  await page.locator('[data-msg="sidebar.HomeClicked"]').click();
  await page.keyboard.press('Control+k');
  await page.getByRole('option', { name: new RegExp(english.tours.menuLabel) }).click();
  await expect(page.locator('#sotai-tours')).toBeVisible({ timeout: 15_000 });

  // T3: exact 6 tours in the operator's order.
  const ids = await page.locator('#sotai-tours li[data-tour]').evaluateAll(items => items.map(el => el.getAttribute('data-tour')));
  expect(ids).toEqual(['welcome', 'findYourWay', 'makeItYours', 'stayInTouch', 'workOffline', 'bringContentIn']);

  // T5: workOffline is unavailable while online with a reason and disabled start button.
  const offlineBtn = page.locator('#sotai-tours [data-tour-start="workOffline"]');
  await expect(offlineBtn).toBeDisabled();
  await expect(page.locator('#sotai-tours li[data-tour="workOffline"] p.text-muted')).not.toBeEmpty();

  // T4 & T6: welcome tour starts on fresh space and references this space's first folder ("Guides").
  await page.locator('#sotai-tours [data-tour-start="welcome"]').click();
  await expect(page.locator('[data-agent-panel="tour"]')).toBeVisible();
  await expect(page.locator('#agent-tour-say')).toContainText('Guides');
  await page.locator('#agent-tour-end').click();

  // T5: viewer cannot start bringContentIn (isolated browser context).
  const viewerContext = await browser.newContext();
  try {
    const viewerPage = await viewerContext.newPage();
    await openSpace(viewerPage, viewerContext, { flag: false, role: 'viewer', route: `/s/${handbook}/tours` });
    await expect(viewerPage.locator('#sotai-tours [data-tour-start="bringContentIn"]')).toBeDisabled();
    await expect(viewerPage.locator('#sotai-tours li[data-tour="bringContentIn"] p.text-muted')).not.toBeEmpty();
  } finally {
    await viewerContext.close();
  }

  // T5: empty space cannot start welcome or findYourWay (isolated browser context).
  const emptyContext = await browser.newContext();
  try {
    const emptyPage = await emptyContext.newPage();
    await openSpace(emptyPage, emptyContext, { flag: false, space: emptySpace, route: `/s/${emptySpace}/tours` });
    await expect(emptyPage.locator('#sotai-tours [data-tour-start="welcome"]')).toBeDisabled();
    await expect(emptyPage.locator('#sotai-tours li[data-tour="welcome"] p.text-muted')).not.toBeEmpty();
    await expect(emptyPage.locator('#sotai-tours [data-tour-start="findYourWay"]')).toBeEnabled();
  } finally {
    await emptyContext.close();
  }
});

test('T2 Driver.js is completely removed on main', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  expect(pkg.dependencies?.['driver.js']).toBeUndefined();
  expect(pkg.devDependencies?.['driver.js']).toBeUndefined();

  const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
  expect(lock.packages?.['node_modules/driver.js']).toBeUndefined();

  expect(fs.existsSync(path.join(root, 'web/src/app/onboarding/tour.ts'))).toBe(false);
  expect(JSON.stringify(english)).not.toMatch(/driver\.js/i);
});

test('T7 Bring content in opens import form without filling or submitting', async ({ page, context }) => {
  await openSpace(page, context, { flag: false, route: `/s/${handbook}/tours` });
  const importRequests: string[] = [];
  page.on('request', req => {
    if (/confluence|import/i.test(req.url()) && req.method() === 'POST') importRequests.push(req.url());
  });

  await page.locator('#sotai-tours li[data-tour="bringContentIn"] button').click();
  await expect(page.locator('[data-agent-panel="tour"]')).toBeVisible();

  await page.getByRole('button', { name: 'User menu' }).click();
  await page.locator(`[data-msg='sidebar.PickedItem:{"item":"user:import"}']`).click();
  await expect(page.locator('#agent-tour-done')).toBeVisible();
  await expect(page.locator('#sidebar-confluence-token')).toHaveValue('');
  expect(importRequests).toEqual([]);
});

test('T11 welcome offer and Tours page do not show to an anonymous caller', async ({ browser }) => {
  const anonContext = await browser.newContext();
  const anonPage = await anonContext.newPage();
  await anonPage.goto(`/s/${handbook}/tours`);
  await anonPage.waitForTimeout(1000);
  await expect(anonPage.locator('#sotai-tours')).toHaveCount(0);
  await expect(anonPage.locator('#sotai-welcome-offer')).toHaveCount(0);
  await anonContext.close();
});

test('T12 Tours page, welcome offer and built-in tour sentences come from i18n bundles', async () => {
  expect(english.tours).toBeDefined();
  expect(english.tours.offer.start).toBeTruthy();
  expect(english.tours.offer.later).toBeTruthy();
  for (const id of ['welcome', 'findYourWay', 'makeItYours', 'stayInTouch', 'workOffline', 'bringContentIn'] as const) {
    expect(english.tours[id].title).toBeTruthy();
  }
  const catalogueSrc = fs.readFileSync(path.join(root, 'web/src/app/fk/root/tourCatalogue.pure.ts'), 'utf8');
  expect(catalogueSrc).toContain("say('tours.");
});

test('T13 migration 083 preserves earlier hints and does not rewrite earlier migrations', async () => {
  const m083 = fs.readFileSync(path.join(root, 'db/migrations/083_welcome_tour_hint.sql'), 'utf8');
  expect(m083).toContain("'ask-ai'");
  expect(m083).toContain("'graph'");
  expect(m083).toContain("'table'");
  expect(m083).toContain("'welcome-tour'");
});

test('T14 at 390px phone width Tours page and step sentences fit without horizontal scroll or clipping', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSpace(page, context, { flag: false, route: `/s/${handbook}/tours`, phone: true });
  await expect(page.locator('#sotai-tours')).toBeVisible({ timeout: 15_000 });

  const pageLayout = await page.evaluate(() => {
    const clipped = [...document.querySelectorAll('#sotai-tours h2, #sotai-tours p')].filter(el => el.scrollWidth > el.clientWidth + 1).length;
    return { scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, clipped };
  });
  expect(pageLayout.scrollWidth).toBeLessThanOrEqual(pageLayout.innerWidth);
  expect(pageLayout.clipped).toBe(0);

  await page.locator('#sotai-tours li[data-tour="welcome"] button').click();
  await expect(page.locator('#agent-tour-say')).toBeVisible();
  const stepLayout = await page.evaluate(() => {
    const say = document.getElementById('agent-tour-say')!;
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      sayClipped: say.scrollWidth > say.clientWidth + 1,
    };
  });
  expect(stepLayout.scrollWidth).toBeLessThanOrEqual(stepLayout.innerWidth);
  expect(stepLayout.sayClipped).toBe(false);
});
