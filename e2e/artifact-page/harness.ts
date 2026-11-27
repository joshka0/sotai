// Shared helpers of the artifact gate's browser cases (world, sessions, frames, proxy log). The
// cases themselves are in isolation.spec.ts, access.spec.ts and viewer.spec.ts.
// Origin: browser cases for HTML artifacts served from the application's own host at /a/:id, isolated by
// a CSP sandbox (ADR 0045 and its addendum; interface: docs/adr/0045-html-artifacts-interface.md).
// Titles start with the failure-list id. `README.md` maps each case to its planted faults.
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import { anonymous, fixture, type Fixture, type Person } from './appInterface.ts';
import { counterBase, foreignBase, proxyBase } from './env.ts';
import { probeHtml } from './probe.ts';

export type Seen = { n: number; method: string; url: string; dest?: string; status: number };

export const log = async (): Promise<Seen[]> => (await fetch(`${proxyBase}/__gate/log`)).json() as Promise<Seen[]>;

export const counts = async (): Promise<Record<string, number>> => (await fetch(`${counterBase}/__counts`)).json() as Promise<Record<string, number>>;

const kept: BrowserContext[] = [];

/** Registers the per-case reset and cleanup; every spec file calls it once. */
export function useGate() {
  test.beforeEach(async () => {
    await fetch(`${proxyBase}/__gate/reset`);
    await fetch(`${counterBase}/__reset`);
  });
  test.afterEach(async () => {
    for (const c of kept.splice(0)) await c.close();
  });
}

export interface World {
  fx: Fixture;
  marker: string;
}

export async function world(): Promise<World> {
  const marker = `ARTIFACT-MARKER-${randomUUID()}`;
  const fx = await fixture(probeHtml(marker));
  await fetch(`${proxyBase}/__gate/reset`);
  await fetch(`${counterBase}/__reset`); // setup traffic is not evidence

  return { fx, marker };
}

export async function as(browser: Browser, who: Person) {
  const context = await browser.newContext();
  kept.push(context);

  if (who.cookie)
    await context.addCookies(
      who.cookie.split('; ').map((pair) => {
        const i = pair.indexOf('=');

        return { name: pair.slice(0, i), value: pair.slice(i + 1), url: proxyBase };
      }),
    );
  const page = await context.newPage();
  const dialogs: string[] = [];
  const urls: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  context.on('request', (r) => urls.push(r.url()));
  page.on('framenavigated', (f) => urls.push(f.url()));

  return { context, page, dialogs, urls };
}

export type Messages = { stage: string; r: any }[];

/** Opens the artifact in a frame of an application-origin page that holds secrets of its own. */
export async function framed(page: Page, route: string, until: 'a' | 'final' = 'final') {
  const harness = `${proxyBase}/__gate/frame?src=${encodeURIComponent(route)}`;
  await page.goto(harness);
  const deadline = Date.now() + 20_000;
  let messages: Messages = [];

  while (Date.now() < deadline) {
    try {
      messages = await page.evaluate(() => (window as any).gateMessages);
    } catch {
      messages = [];
    }

    if (messages.some((m) => m.stage === until)) break;

    if (page.url() !== harness) break;
    await page.waitForTimeout(250);
  }

  const stage = (s: string) => messages.find((m) => m.stage === s)?.r;

  return { harness, a: stage('a'), final: stage('final') };
}

export async function direct(page: Page, route: string) {
  await page.goto(`${proxyBase}${route}`);
  await page.locator('#out[data-stage]').waitFor({ state: 'attached', timeout: 20_000 });

  return JSON.parse((await page.locator('#out').textContent())!);
}

export const ran = (r: any, why = 'harness: the artifact must run') => expect(r?.ran, why).toBe(true);

export const threw = (v: unknown, what: string) => expect(v, what).toMatch(/^threw:/);
