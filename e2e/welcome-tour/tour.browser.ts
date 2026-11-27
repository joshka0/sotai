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
type HostState = {
  messages: { index: number; origin: 'person' | 'agent' | 'system'; tag: string }[];
  tour: { at: number; status: 'running' | 'done' | 'cancelled'; steps: number } | null;
};

declare global {
  interface Window {
    __spotMeasureCount?: number;
    __tourTestAnnouncements?: string[];
    __tourTops?: number[];
    __reducedTops?: number[];
    __spotRef?: Element | null;
    sotaiAgent?: {
      tools: () => { name: string }[];
      call: (name: string, args?: Schema.Json) => Promise<{ ok: boolean }>;
      host: () => HostState;
      proposeTour: (input: TourInput) => { ok: boolean };
    };
  }
}

let seeded: SeededWorld;
let handbook = '';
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
  ({ handbook, guidesId, referenceId, guidesPageId } = seeded);
});

async function openFresh(page: Page, context: BrowserContext, options?: { phone?: boolean }) {
  const { cookie } = await freshAccount(origin, seeded);
  await setCookie(context, cookie);
  await page.addInitScript(() => {
    localStorage.setItem('sotai:agent-surface', '1');
    localStorage.setItem('sotai:locale', 'en');
  });
  await page.goto(`/s/${handbook}`);
  await expect.poll(() => page.evaluate(() => Boolean(window.sotaiAgent?.proposeTour)), { timeout: 30_000 }).toBe(true);
  if (options?.phone) {
    if (!(await page.locator('#sidebar-space-menu-trigger').isVisible())) {
      await page.keyboard.press('Alt+t');
    }
  }
  await expect(page.locator('#sidebar-space-menu-trigger')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('[data-row-action="toggle"]')).toHaveCount(2);
}

const host = (page: Page) => page.evaluate(() => window.sotaiAgent!.host());
const row = (page: Page, id: string) => page.locator(`[data-msg='sidebar.RowToggled:{"id":"${id}"}']`);
const twoFolderPlan = (): TourInput => ({
  question: 'How do I open both folders?',
  steps: [
    { tool: 'sidebar.RowToggled', args: { id: guidesId }, say: 'Open Guides first.' },
    { tool: 'sidebar.RowToggled', args: { id: referenceId }, say: 'Open Reference next.' },
  ],
});

const ringSelector = (page: Page) => page.evaluate(() =>
  [...document.querySelectorAll('style')]
    .map(node => node.textContent ?? '')
    .find(text => text.includes('sotai-tour-pulse'))
    ?.trim()
    .split(' {')[0]
    .trim() ?? null);

async function boxes(page: Page, selector: string) {
  return page.evaluate(target => {
    const rect = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    };
    const spot = document.querySelector('sotai-tour-spotlight');
    const visible = spot instanceof HTMLElement && !spot.hidden;
    return {
      control: rect(document.querySelector(target)),
      ring: visible ? rect(spot) : null,
    };
  }, selector);
}

function expectBoxesMatch(
  a: { left: number; top: number; width: number; height: number } | null,
  b: { left: number; top: number; width: number; height: number } | null,
  tolerance = 3,
) {
  expect(a).not.toBeNull();
  expect(b).not.toBeNull();
  expect(Math.abs(a!.left - b!.left)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(a!.top - b!.top)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(a!.width - b!.width)).toBeLessThanOrEqual(tolerance);
  expect(Math.abs(a!.height - b!.height)).toBeLessThanOrEqual(tolerance);
}

test('F1 tour advances only on person actions, never on agent calls or timers', async ({ page, context }) => {
  await openFresh(page, context);
  const res = await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan());
  expect(res.ok).toBe(true);
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });

  const callRes = await page.evaluate(id => window.sotaiAgent!.call('sidebar.RowToggled', { id }), guidesId);
  expect(callRes.ok).toBe(true);
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });

  await page.waitForTimeout(900);
  expect((await host(page)).tour).toMatchObject({ at: 0, status: 'running' });
});

test('F2 quick second click inside move time advances immediately and is not lost', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);

  await row(page, guidesId).click();
  expect((await host(page)).tour).toMatchObject({ at: 1, status: 'running' });

  await row(page, referenceId).click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
  expect((await host(page)).tour?.at).toBe(2);
});

test('F3 spotlight does not take pointer events and coordinate click hits the control', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await page.waitForTimeout(300);

  const pe = await page.evaluate(() => getComputedStyle(document.querySelector('sotai-tour-spotlight')!).pointerEvents);
  expect(pe).toBe('none');

  const box = await row(page, guidesId).boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await expect.poll(async () => (await host(page)).tour?.at).toBe(1);
});

test('F4 gate A7 style rule exists, contains sotai-tour-pulse, and starts with step selector', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await expect.poll(() => ringSelector(page)).toBeTruthy();

  const selector = await ringSelector(page);
  expect(selector).toBeTruthy();
  await expect(page.locator(selector!)).toHaveAttribute('data-msg', `sidebar.RowToggled:{"id":"${guidesId}"}`);
});

test('F5 ending the tour removes the spotlight from screen', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(1);

  await page.locator('#agent-tour-end').click();
  await expect.poll(async () => (await host(page)).tour).toBeNull();
  await expect(page.locator('[data-agent-panel="tour"]')).toHaveCount(0);
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
  expect(await ringSelector(page)).toBeNull();
});

test('F6 completing the tour removes the spotlight from the last control', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);

  await row(page, guidesId).click();
  await row(page, referenceId).click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
  expect(await ringSelector(page)).toBeNull();
});

test('F7 F9 spotlight covers the control and follows it on row insertion and viewport resize', async ({ page, context }) => {
  await openFresh(page, context);
  const plan: TourInput = {
    question: 'Open Reference',
    steps: [{ tool: 'sidebar.RowToggled', args: { id: referenceId }, say: 'Open Reference.' }],
  };
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan)).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();

  const sel = await ringSelector(page);
  expect(sel).toBeTruthy();

  const samples: { t: number; ringTop: number | null; controlTop: number | null; gap: number | null }[] = [];
  let settledCount = 0;
  let prevRingTop: number | null = null;
  for (let i = 0; i < 30; i++) {
    const sample = await boxes(page, sel!);
    const ringTop = sample.ring?.top ?? null;
    const controlTop = sample.control?.top ?? null;
    const gap = ringTop !== null && controlTop !== null ? Math.abs(ringTop - controlTop) : null;
    samples.push({ t: i * 50, ringTop, controlTop, gap });
    if (ringTop !== null && prevRingTop !== null && Math.abs(ringTop - prevRingTop) < 0.1) {
      settledCount += 1;
      if (settledCount >= 2 && gap !== null && gap <= 3) break;
    } else {
      settledCount = 0;
    }
    prevRingTop = ringTop;
    await page.waitForTimeout(50);
  }
  fs.writeFileSync(path.join(evidence, 'f7-samples.json'), JSON.stringify(samples, null, 2));

  const initial = await boxes(page, sel!);
  expectBoxesMatch(initial.ring, initial.control);

  // Expand Guides above Reference via agent call (row added above without step change).
  await page.evaluate(id => window.sotaiAgent!.call('sidebar.RowToggled', { id }), guidesId);
  await expect(page.getByRole('button', { name: 'Guides introduction', exact: true })).toBeVisible();

  const maxGap = async () => {
    const b = await boxes(page, sel!);
    if (!b.ring || !b.control) return Number.POSITIVE_INFINITY;
    return Math.max(
      Math.abs(b.ring.left - b.control.left),
      Math.abs(b.ring.top - b.control.top),
      Math.abs(b.ring.width - b.control.width),
      Math.abs(b.ring.height - b.control.height),
    );
  };

  await expect.poll(maxGap, { timeout: 1500 }).toBeLessThanOrEqual(3);
  const afterInsert = await boxes(page, sel!);
  expect(Math.abs(afterInsert.control!.top - initial.control!.top)).toBeGreaterThan(10);
  expectBoxesMatch(afterInsert.ring, afterInsert.control);

  // Resize viewport and check spotlight follows.
  await page.setViewportSize({ width: 960, height: 600 });
  await expect.poll(maxGap, { timeout: 1500 }).toBeLessThanOrEqual(3);
  const afterResize = await boxes(page, sel!);
  expectBoxesMatch(afterResize.ring, afterResize.control);
});

test('F8 spotlight travels smoothly between controls when motion is allowed', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await page.waitForTimeout(550);

  const y0 = (await row(page, guidesId).boundingBox())!.y;
  const y1 = (await row(page, referenceId).boundingBox())!.y;
  expect(Math.abs(y1 - y0)).toBeGreaterThan(15);

  await page.evaluate(() => {
    const tops: number[] = [];
    window.__tourTops = tops;
    const start = performance.now();
    const tick = () => {
      const spot = document.querySelector('sotai-tour-spotlight');
      if (spot) tops.push(spot.getBoundingClientRect().top);
      if (performance.now() - start < 520) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await row(page, guidesId).click();
  await page.waitForTimeout(550);

  const tops = await page.evaluate(() => window.__tourTops ?? []);
  const lo = Math.min(y0, y1) + 2;
  const hi = Math.max(y0, y1) - 2;
  const intermediate = tops.filter(t => t > lo && t < hi);
  expect(intermediate.length).toBeGreaterThan(0);
});

test('F10 spotlight hides when target control is away or not on screen', async ({ page, context }) => {
  await openFresh(page, context);
  const plan: TourInput = {
    question: 'Read Guides introduction',
    steps: [
      { tool: 'sidebar.RowToggled', args: { id: guidesId }, say: 'Open Guides.' },
      { tool: 'sidebar.RowClicked', args: { id: guidesPageId }, say: 'Open Guides introduction.' },
    ],
  };
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), plan)).ok).toBe(true);

  await row(page, guidesId).click();
  await expect(page.locator('#agent-tour-step')).toContainText('Step 2 of 2');
  await page.waitForTimeout(550);

  // Collapse Guides so step 2's control goes away / is off screen.
  await row(page, guidesId).click();
  await expect(page.getByRole('button', { name: 'Guides introduction', exact: true })).toHaveCount(0);
  await page.waitForTimeout(100);

  const hidden = await page.evaluate(() => {
    const spot = document.querySelector('sotai-tour-spotlight');
    return spot instanceof HTMLElement ? spot.hidden : null;
  });
  expect(hidden).toBe(true);
});

test('F11 spotlight stacks below open menus and is not hidden under the sidebar header', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await page.waitForTimeout(300);

  // Spotlight z-index (40) is above normal header/content and below open menus/dialogs (>= 50).
  const spotZ = await page.evaluate(() => {
    const z = getComputedStyle(document.querySelector('sotai-tour-spotlight')!).zIndex;
    return z === 'auto' ? 0 : Number(z);
  });
  const headerZ = await page.evaluate(() => {
    const el = document.getElementById('sidebar-space-menu-trigger')!.closest('header, [data-sidebar-header]') ?? document.getElementById('sidebar-space-menu-trigger')!;
    const z = getComputedStyle(el).zIndex;
    return z === 'auto' ? 0 : Number(z);
  });
  expect(spotZ).toBeGreaterThan(headerZ);

  // Open a menu above the page and verify it is above the spotlight and clickable.
  await page.locator('#sidebar-user-menu-trigger').click();
  const menuItem = page.locator(`[data-msg='sidebar.PickedItem:{"item":"user:import"}']`);
  await expect(menuItem).toBeVisible();
  const menuZ = await page.evaluate(() => {
    const item = document.querySelector(`[data-msg='sidebar.PickedItem:{"item":"user:import"}']`)!;
    const menu = item.closest('[role="menu"]') ?? item.parentElement!;
    const z = getComputedStyle(menu).zIndex;
    return z === 'auto' ? 0 : Number(z);
  });
  expect(menuZ).toBeGreaterThan(spotZ);
  await menuItem.click();
  await expect(page.locator('#sidebar-confluence-token')).toBeVisible();
});

test('F12 spotlight is aria-hidden and not focusable by Tab', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toHaveAttribute('aria-hidden', 'true');

  const tabIndex = await page.evaluate(() => {
    const spot = document.querySelector('sotai-tour-spotlight');
    return spot instanceof HTMLElement ? spot.tabIndex : null;
  });
  expect(tabIndex).toBe(-1);

  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab');
    const focusedSpot = await page.evaluate(() => {
      const spot = document.querySelector('sotai-tour-spotlight');
      return Boolean(spot && (document.activeElement === spot || spot.contains(document.activeElement)));
    });
    expect(focusedSpot).toBe(false);
  }
});

test('F13 no frame loop keeps measuring after tour ends, and two tours do not leave two loops', async ({ page, context }) => {
  await openFresh(page, context);

  await page.evaluate(() => {
    window.__spotMeasureCount = 0;
    const origQS = document.querySelector.bind(document);
    document.querySelector = (selector: string) => {
      if (selector.startsWith('[data-msg')) {
        window.__spotMeasureCount = (window.__spotMeasureCount ?? 0) + 1;
      }
      return origQS(selector);
    };
  });

  await page.evaluate(() => { window.__spotMeasureCount = 0; });
  await page.waitForTimeout(250);
  const idleBefore = await page.evaluate(() => window.__spotMeasureCount ?? 0);
  expect(idleBefore).toBe(0);

  // Tour 1
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await page.evaluate(() => { window.__spotMeasureCount = 0; });
  await page.waitForTimeout(250);
  const during1 = await page.evaluate(() => window.__spotMeasureCount ?? 0);
  expect(during1).toBeGreaterThan(3);

  // End tour 1
  await page.locator('#agent-tour-end').click();
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
  await page.evaluate(() => { window.__spotMeasureCount = 0; });
  await page.waitForTimeout(250);
  const after1 = await page.evaluate(() => window.__spotMeasureCount ?? 0);
  expect(after1).toBe(0);

  // Tour 2
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await page.evaluate(() => { window.__spotMeasureCount = 0; });
  await page.waitForTimeout(250);
  const during2 = await page.evaluate(() => window.__spotMeasureCount ?? 0);
  expect(during2).toBeGreaterThan(3);
  expect(during2).toBeLessThanOrEqual(during1 + 6);
});

test('F14 spotlight handles quotes, backslashes and newlines in data-msg selector', async ({ page, context }) => {
  await openFresh(page, context);
  const result = await page.evaluate(() => {
    const rawKey = 'test.Msg:{"v":"a"b\\c\nd"}';
    const btn = document.createElement('button');
    btn.setAttribute('data-msg', rawKey);
    btn.style.position = 'fixed';
    btn.style.left = '120px';
    btn.style.top = '140px';
    btn.style.width = '90px';
    btn.style.height = '32px';
    document.body.appendChild(btn);

    const escaped = rawKey.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r\n|\r|\n/g, '\\a ').replace(/\0/g, '\\fffd ');
    const selector = `[data-msg="${escaped}"]`;
    const spot = document.createElement('sotai-tour-spotlight');
    spot.style.display = 'block';
    spot.style.position = 'fixed';
    spot.style.left = '0';
    spot.style.top = '0';
    Reflect.set(spot, 'target', selector);
    document.body.appendChild(spot);

    return new Promise<{ hidden: boolean; rect: { left: number; top: number; width: number; height: number } }>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const r = spot.getBoundingClientRect();
        const hidden = spot.hidden;
        spot.remove();
        btn.remove();
        resolve({ hidden, rect: { left: r.left, top: r.top, width: r.width, height: r.height } });
      }));
    });
  });

  expect(result.hidden).toBe(false);
  expectBoxesMatch(result.rect, { left: 120, top: 140, width: 90, height: 32 }, 2);
});

test('F15 step text changes with the step and old text is gone after move', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);

  await expect(page.locator('#agent-tour-say')).toHaveText('Open Guides first.');
  await expect(page.locator('[data-agent-panel="tour"]')).not.toContainText('Open Reference next.');

  await row(page, guidesId).click();
  await page.waitForTimeout(550);

  await expect(page.locator('#agent-tour-say')).toHaveCount(1);
  await expect(page.locator('#agent-tour-say')).toHaveText('Open Reference next.');
  await expect(page.locator('[data-agent-panel="tour"]')).not.toContainText('Open Guides first.');
});

test('F16 progress bar reflects current step and reaches 100% when tour is done', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('#agent-tour-progress')).toBeAttached();

  const ratio = () => page.evaluate(() => {
    const bar = document.getElementById('agent-tour-progress')!;
    const track = bar.parentElement!;
    return bar.getBoundingClientRect().width / track.getBoundingClientRect().width;
  });

  expect(await ratio()).toBeLessThan(0.05);

  await row(page, guidesId).click();
  await page.waitForTimeout(550);
  expect(Math.abs((await ratio()) - 0.5)).toBeLessThan(0.05);

  await row(page, referenceId).click();
  await page.waitForTimeout(550);
  expect(Math.abs((await ratio()) - 1)).toBeLessThan(0.05);
});

test('F17 live-region announcements keep expected count, wording and timing', async ({ page, context }) => {
  await openFresh(page, context);
  await page.evaluate(() => {
    window.__tourTestAnnouncements = [];
    new MutationObserver(records => {
      const region = document.getElementById('sotai-agent-announcer');
      if (!region) return;
      const changed = records.some(record => region === record.target || region.contains(record.target)
        || [...record.addedNodes].some(node => node === region || node.contains(region)));
      if (changed) window.__tourTestAnnouncements!.push(region.textContent ?? '');
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  });

  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('#sotai-agent-announcer')).toHaveAttribute('role', 'status');
  await expect(page.locator('#sotai-agent-announcer')).toHaveAttribute('aria-live', 'polite');
  await page.waitForTimeout(500);

  await row(page, guidesId).click();
  await page.waitForTimeout(500);
  await row(page, referenceId).click();
  await page.waitForTimeout(500);

  const announcements = await page.evaluate(() => (window.__tourTestAnnouncements ?? []).filter(Boolean));
  expect(announcements.length).toBe(3);
  expect(announcements[0]).toContain(english.agentSurface.tour.started);
  expect(announcements[1]).toContain(english.agentSurface.tour.stepOf.replace('{{at}}', '2').replace('{{count}}', '2'));
  expect(announcements[2]).toContain(english.agentSurface.tour.finished);
});

test('F18 F19 tour motion uses only shared tokens from motion.css with no duplicates', async () => {
  const stripComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const tourFiles = [
    path.join(root, 'web/src/app/fk/agentSurface/tourView.ts'),
    path.join(root, 'web/src/app/fk/agentSurface/spotlight.ts'),
  ];

  for (const file of tourFiles) {
    const code = stripComments(fs.readFileSync(file, 'utf8'));
    expect(code, `${file} literal duration`).not.toMatch(/\b\d+(\.\d+)?m?s\b/);
    expect(code, `${file} cubic-bezier`).not.toContain('cubic-bezier(');
    expect(code, `${file} keyword easing`).not.toMatch(/\b(?:ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end)\b(?!-)/);
  }

  const motionPath = path.join(root, 'web/src/theme/motion.css');
  const motionCss = stripComments(fs.readFileSync(motionPath, 'utf8'));
  const defs = [...motionCss.matchAll(/(--(?:motion|ease)-[a-z0-9-]+)\s*:\s*([^;]+);/g)];
  expect(defs.length).toBeGreaterThan(0);

  // Inside each media/block, no duplicate token name with different values.
  const outsideReduce = motionCss.split('@media')[0]!;
  const seen = new Map<string, string>();
  for (const m of outsideReduce.matchAll(/(--(?:motion|ease)-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const [, name, val] = m;
    if (seen.has(name!)) expect(seen.get(name!)).toBe(val!.trim());
    seen.set(name!, val!.trim());
  }

  // No other CSS file under web/src defines --motion-* or --ease-*.
  const cssFiles: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.css') && full !== motionPath) cssFiles.push(full);
    }
  };
  walk(path.join(root, 'web/src'));
  for (const cssFile of cssFiles) {
    const content = stripComments(fs.readFileSync(cssFile, 'utf8'));
    expect(content, `${cssFile} redefines motion tokens`).not.toMatch(/--(?:motion|ease)-[a-z0-9-]+\s*:/);
  }
});

test('F20 F21 F29 reduced motion removes travel, fades and pulse while tour still works', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await expect(page.locator('#agent-tour-say')).toBeVisible();

  const durations = await page.evaluate(() => {
    const spot = getComputedStyle(document.querySelector('sotai-tour-spotlight')!);
    const say = getComputedStyle(document.getElementById('agent-tour-say')!);
    const bar = getComputedStyle(document.getElementById('agent-tour-progress')!);
    return {
      spotTransition: spot.transitionDuration,
      spotAnimation: spot.animationDuration,
      sayAnimation: say.animationDuration,
      barTransition: bar.transitionDuration,
    };
  });

  for (const d of Object.values(durations)) {
    for (const part of d.split(',')) expect(parseFloat(part)).toBe(0);
  }

  // F20: spotlight jumps in 1 frame without intermediate frames between controls.
  const y0 = (await row(page, guidesId).boundingBox())!.y;
  const y1 = (await row(page, referenceId).boundingBox())!.y;
  await page.evaluate(() => {
    const tops: number[] = [];
    window.__reducedTops = tops;
    const start = performance.now();
    const tick = () => {
      const spot = document.querySelector('sotai-tour-spotlight');
      if (spot) tops.push(spot.getBoundingClientRect().top);
      if (performance.now() - start < 250) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  await row(page, guidesId).click();
  await page.waitForTimeout(280);
  const tops = await page.evaluate(() => window.__reducedTops ?? []);
  const lo = Math.min(y0, y1) + 2;
  const hi = Math.max(y0, y1) - 2;
  expect(tops.filter(t => t > lo && t < hi)).toEqual([]);

  // F21: tour still advances, rings second control, updates text, and finishes.
  await expect(page.locator('#agent-tour-say')).toHaveText('Open Reference next.');
  const sel2 = await ringSelector(page);
  expect(sel2).toBeTruthy();
  const b2 = await boxes(page, sel2!);
  expectBoxesMatch(b2.ring, b2.control);

  await row(page, referenceId).click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
});

test('F22 reduced motion change during an active tour takes effect immediately', async ({ page, context }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();

  const before = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--motion-move').trim());
  expect(parseFloat(before)).toBeGreaterThan(0);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const after = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--motion-move').trim());
  expect(parseFloat(after)).toBe(0);
  const spotTransition = await page.evaluate(() => getComputedStyle(document.querySelector('sotai-tour-spotlight')!).transitionDuration);
  for (const part of spotTransition.split(',')) expect(parseFloat(part)).toBe(0);
});

test('F23 F28 ring and dim follow dark theme and custom instance theme tokens', async ({ page, context }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await page.waitForTimeout(400);

  const readColors = () => page.evaluate(() => {
    const rootStyle = getComputedStyle(document.documentElement);
    const spotStyle = getComputedStyle(document.querySelector('sotai-tour-spotlight')!);
    return {
      accentToken: rootStyle.getPropertyValue('--color-accent').trim(),
      scrimToken: rootStyle.getPropertyValue('--color-scrim').trim(),
      outlineColor: spotStyle.outlineColor,
      boxShadow: spotStyle.boxShadow,
    };
  });

  const light = await readColors();

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(100);
  const dark = await readColors();
  expect(dark.outlineColor).not.toBe(light.outlineColor);
  expect(dark.boxShadow).not.toBe(light.boxShadow);

  // Custom instance theme overrides.
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--theme-accent', 'rgb(255, 0, 128)');
    document.documentElement.style.setProperty('--theme-overlay', 'rgba(10, 20, 30, 0.8)');
  });
  await page.waitForTimeout(100);
  const custom = await readColors();
  expect(custom.outlineColor).toBe('rgb(255, 0, 128)');
  expect(custom.boxShadow).not.toBe(dark.boxShadow);
});

test('F24 at 390px phone width spotlight aligns with control and adds no horizontal scroll', async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFresh(page, context, { phone: true });

  // On phone width, open the sidebar drawer if closed.
  if (!(await row(page, guidesId).isVisible())) {
    await page.keyboard.press('Alt+t');
    await expect(row(page, guidesId)).toBeVisible();
    await page.waitForTimeout(350);
  }

  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await page.waitForTimeout(550);

  const scrollCheck = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollCheck.scrollWidth).toBeLessThanOrEqual(scrollCheck.innerWidth);

  const sel = await ringSelector(page);
  expect(sel).toBeTruthy();
  const b = await boxes(page, sel!);
  expectBoxesMatch(b.ring, b.control);
});

test('F25 F26 F27 focus dim leaves control and panel bright, passes clicks, stays across steps and clears on end or away', async ({ page, context }) => {
  await openFresh(page, context);
  expect((await page.evaluate(input => window.sotaiAgent!.proposeTour(input), twoFolderPlan())).ok).toBe(true);
  await expect(page.locator('sotai-tour-spotlight')).toBeVisible();
  await expect(page.locator('#agent-tour-say')).toBeVisible();
  await page.waitForTimeout(400);

  // F25: spotlight interior is transparent (control at full brightness), panel is above dim.
  const dimInfo = await page.evaluate(() => {
    const spot = document.querySelector('sotai-tour-spotlight')!;
    const style = getComputedStyle(spot);
    const say = document.getElementById('agent-tour-say')!;
    const r = say.getBoundingClientRect();
    const stack = document.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      bg: style.backgroundColor,
      boxShadow: style.boxShadow,
      sayAboveSpot: stack.indexOf(say) >= 0 && (stack.indexOf(spot) === -1 || stack.indexOf(say) < stack.indexOf(spot)),
    };
  });
  expect(dimInfo.bg).toBe('rgba(0, 0, 0, 0)');
  expect(dimInfo.boxShadow).not.toBe('none');
  expect(dimInfo.sayAboveSpot).toBe(true);

  // F26: clicking another control on the dimmed page (Reference) is not blocked by the dim.
  await row(page, referenceId).click();
  await expect(row(page, referenceId)).toHaveAttribute('aria-expanded', 'true');

  // F27: spotlight node persists (does not flash off/on) across step change, and clears on end.
  const spotBefore = await page.evaluate(() => {
    window.__spotRef = document.querySelector('sotai-tour-spotlight');
    return Boolean(window.__spotRef);
  });
  expect(spotBefore).toBe(true);

  await row(page, guidesId).click();
  await expect(page.locator('#agent-tour-step')).toContainText('Step 2 of 2');
  const sameNode = await page.evaluate(() =>
    document.querySelector('sotai-tour-spotlight') === window.__spotRef);
  expect(sameNode).toBe(true);

  await row(page, referenceId).click();
  await expect.poll(async () => (await host(page)).tour?.status).toBe('done');
  await expect(page.locator('sotai-tour-spotlight')).toHaveCount(0);
});
