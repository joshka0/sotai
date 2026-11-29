// The gate's shared builder: phases, cases, pages, the populated instance's
// state, and the selectors and checks that several scenarios use.

import assert from 'node:assert/strict';
import type { Page, Locator } from '@playwright/test';
import { Stack } from './stack.ts';
import { HTTP, Actor, createSpace, instanceWide, adminSpaces, contentCount } from './api.ts';
import { BrowserGate, type Mode, type Viewport } from './browser.ts';
import { startConfluence, startOidc } from './mocks.ts';
import { type Case, note, Prerequisite } from '../theme/evidence.ts';

export type Phase = { name: string; setup: () => Promise<void>; cases: Case[] };

export class NotRunCase implements Case {
  readonly id: string;
  readonly name: string;
  readonly reason: string;
  readonly run: () => Promise<void>;
  constructor({ id, name, reason, run }: Case & { reason: string }) {
    this.id = id;
    this.name = name;
    this.reason = reason;
    this.run = run;
  }
}

export type Ctx = {
  stack: Stack;
  http: HTTP;
  browser: BrowserGate;
  folder: string;
  oidc: Awaited<ReturnType<typeof startOidc>>;
  confluence: Awaited<ReturnType<typeof startConfluence>>;
};

export const CHOICES = ['Import from Confluence', 'Start blank', 'Use a template'];

export const COMBOS: [Mode, Viewport][] = [
  ['light', 'desktop'],
  ['dark', 'desktop'],
  ['light', 'phone'],
  ['dark', 'phone'],
];

export const CREATE_SPACE = /create (?:a |the |your )?(?:new |first )?space|new space/i;

export const CREATE_ACTION = /^(?:new|create|add|upload)\b/i;

export const DEVELOPER_WORDS = /\b(?:path|slug|repo|repository|markdown file|git)\b|\.md\b/i;

export const INSTANCE_DECISION = /api key|\bprovider\b|\bcursor\b|openai|anthropic|\bmodel\b/i;

export const AI_WORDS = /\bAI\b|assistant/i;

export const HINTS = ['ask-ai', 'graph', 'table'] as const;

export type Hint = (typeof HINTS)[number];

export const startScreen = (page: Page) => page.getByTestId('start-screen');

export const choiceRadio = (page: Page, choice: string) => startScreen(page).getByRole('radio', { name: choice, exact: true });

/** What a user clicks to pick a choice: its label row. The radio input itself sits under the styled control and takes no pointer. */
export const choiceLabel = (page: Page, choice: string) =>
  startScreen(page)
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: choice, exact: true }) });

export async function choose(page: Page, choice: string) {
  await choiceLabel(page, choice).click();
  assert.ok(await choiceRadio(page, choice).isChecked(), `clicking "${choice}" did not select it`);
  await startScreen(page).getByRole('button', { name: 'Continue', exact: true }).click();
}

/** Exactly one element in `main` with this accessible name, as a button or a link. */
export function mainControl(page: Page, name: string | RegExp) {
  return page
    .getByRole('main')
    .getByRole('button', { name, exact: typeof name === 'string' })
    .or(page.getByRole('main').getByRole('link', { name, exact: typeof name === 'string' }));
}

/** Accessible names of the visible controls with these roles under `scope`, in document order, read from the accessibility tree. */
export async function accessibleNames(scope: Locator, roles: readonly string[]) {
  const line = new RegExp(`^\\s*- (?:${roles.join('|')}) ("(?:[^"\\\\]|\\\\.)*")`);

  return (await scope.ariaSnapshot())
    .split('\n')
    .flatMap((text) => {
      const match = line.exec(text);

      return match ? [(JSON.parse(match[1]) as string).replace(/\s+/g, ' ').trim()] : [];
    })
    .filter(Boolean);
}

export function controlNames(scope: Locator) {
  return accessibleNames(scope, ['button', 'link', 'menuitem', 'radio']);
}

export function oneSentence(text: string) {
  const parts = text
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.trim().length > 0);

  return parts.length === 1 && text.trim().length >= 12 && /[.!?]$/.test(text.trim());
}

export async function noUnaskedTour(page: Page) {
  await page.waitForTimeout(2500);
  const popovers = await page.locator('.driver-popover:visible').count();
  const dialogs = await page.locator('[role="dialog"]:visible, [aria-modal="true"]:visible').count();
  const url = new URL(page.url()).pathname;
  note(`after ${url}: popovers=${popovers}, dialogs=${dialogs}`);
  assert.equal(popovers, 0, 'a tour popover opened without the user asking');
  assert.equal(dialogs, 0, 'a dialog (tour, feature or AI screen) opened without the user asking');
  assert.notEqual(url, '/welcome', 'the welcome tour opened without the user asking');
}

type Who = (combo: string) => Actor | Promise<Actor>;

export class Gate {
  readonly phases: Phase[] = [];
  private current: Phase | undefined;
  admin!: Actor;
  /** The populated instance: space slugs, page and folder ids, and its people. */
  readonly s = { closed: '', open: '', open2: '', empty: '', table: '', folder: '' };
  readonly u: Record<string, Actor> = {};
  readonly tourTexts: string[] = [];
  readonly hintTexts: string[] = [];
  private readonly hintUsers: Record<string, Actor> = {};
  readonly http: HTTP;
  readonly browser: BrowserGate;
  readonly stack: Stack;
  constructor(readonly c: Ctx) {
    this.http = c.http;
    this.browser = c.browser;
    this.stack = c.stack;
  }
  phase(name: string, setup: () => Promise<void>) {
    this.current = { name, setup, cases: [] };
    this.phases.push(this.current);
  }
  test(id: string, name: string, run: () => Promise<void>) {
    const p = this.current!;
    p.cases.push({ id, name: `${p.name}: ${name}`, run });
  }
  notRun(id: string, name: string, reason: string, run: () => Promise<void>) {
    this.current!.cases.push(new NotRunCase({ id, name: `${this.current!.name}: ${name}`, reason, run }));
  }
  async fresh(label: string) {
    await this.stack.instance(label);
    await this.http.bucket();
  }
  async withPage<T>(actor: Actor | null | undefined, run: (page: Page) => Promise<T>, mode: Mode = 'light', viewport: Viewport = 'desktop') {
    if (actor === undefined || actor?.cookie === '') throw new Prerequisite('the account this case needs was not created');
    const page = await this.browser.page(actor, mode, viewport);

    try {
      return await run(page);
    } catch (error) {
      await this.browser.shot(page, 'failure');
      throw error;
    } finally {
      await page.context().close();
    }
  }
  async counts() {
    const spaces = await adminSpaces(this.admin);

    return { spaces: spaces.length, content: await contentCount(this.admin), slugs: spaces.map((x) => x.slug) };
  }
  inviteUser(email: string, grants: { node: string; role: string }[] = []) {
    return this.http.accept(this.admin, email, grants);
  }
  async hintUser(key: string) {
    this.hintUsers[key] ??= await this.inviteUser(`hint.${key.replace(/[^a-z0-9]/gi, '').toLowerCase()}@example.com`, [
      { node: this.s.closed, role: 'editor' },
    ]);

    return this.hintUsers[key];
  }
  /** Two instance-wide spaces, whether or not I4 and I7 ran first. */
  async ensureOpen() {
    await instanceWide(this.admin, this.s.open);

    if (!this.s.open2) {
      this.s.open2 = await createSpace(this.admin, 'Gate second open space');
      await instanceWide(this.admin, this.s.open2);
    }
  }
  /** X3 (axe) in four combinations and X4 (layout) at 390x844 for one screen. */
  screenChecks(screen: string, open: (page: Page) => Promise<void>, actor: Who) {
    const check = (id: 'X3' | 'X4', mode: Mode, viewport: Viewport) =>
      this.test(id, `${screen} ${mode} ${viewport}`, async () =>
        this.withPage(
          await actor(`${id}${mode}${viewport}`),
          async (page) => {
            await open(page);
            await this.browser.shot(page, `${screen}-${mode}-${viewport}`);

            if (id === 'X3') {
              const violations = await this.browser.axe(page, `${screen}-${mode}-${viewport}`);
              assert.deepEqual(
                violations.map((v) => `${v.id} ${v.targets.join(', ')}`),
                [],
                `axe WCAG 2.1 AA violations on ${screen}`,
              );
            } else {
              const issues = await this.browser.layout(page, `${screen}-${mode}`);
              assert.deepEqual(issues, [], `${screen} at 390x844 clips a control or scrolls sideways`);
            }
          },
          mode,
          viewport,
        ),
      );

    for (const [mode, viewport] of COMBOS) check('X3', mode, viewport);

    for (const mode of ['light', 'dark'] as const) check('X4', mode, 'phone');
  }
  /** On a phone the sidebar is a drawer: open it when the control lives there. */
  async reveal(page: Page, name: string) {
    await page.getByRole('main').first().waitFor();

    const onScreen = () =>
      page
        .getByRole('button', { name, exact: true })
        .first()
        .evaluate((el) => {
          const r = el.getBoundingClientRect();

          return r.width > 0 && r.right > 0 && r.left < innerWidth;
        })
        .catch(() => false);

    // The toggle is named "Show sidebar" or "Hide sidebar" depending on the stored desktop state.
    for (let i = 0; i < 2 && !(await onScreen()); i++) {
      await page
        .getByRole('button', { name: /^(Show|Hide) sidebar$/ })
        .first()
        .click()
        .catch(() => undefined);
      await page.waitForTimeout(700);
    }
  }
}
