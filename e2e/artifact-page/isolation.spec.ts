// Browser cases: the artifact cannot escape its sandbox: storage, cookies, navigation, forms, dialogs, network, nested frames. Titles start with the failure-list id; README.md maps them to plants.
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { anonymous, type Person } from './appInterface.ts';
import { counterBase, foreignBase, proxyBase } from './env.ts';
import { probeHtml } from './probe.ts';
import { as, counts, direct, framed, log, ran, threw, useGate, world } from './harness.ts';

useGate();

test('[AF01a] framed on an application page, the artifact has an opaque origin and no access to its storage, cookies or DOM', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  const { a } = await framed(page, fx.route, 'a');
  ran(a);
  expect(a.origin, 'window.origin of the artifact').toBe('null');
  expect(a.styled && a.net.dataImage === 'loaded', `harness: inline style and data: image must work, or the CSP is not the one under test (styled=${a.styled} net=${JSON.stringify(a.net)})`).toBe(true);
  threw(a.cookie, 'document.cookie'); threw(a.local, 'localStorage'); threw(a.session, 'sessionStorage'); threw(a.idb, 'indexedDB');
  expect(a.parentDoc, 'parent.document').toBe('threw:SecurityError');
  expect(a.topDoc, 'top.document').toBe('threw:SecurityError');
  expect(JSON.stringify(a), 'no secret of the application page may appear in the report').not.toMatch(/SENTINEL|SECRET-DOM/);
});

test('[AF01b] opened directly at /a/:id, the artifact has an opaque origin and no storage, so a link to it is no way in', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  const a = await direct(page, fx.route);
  ran(a);
  expect(a.origin).toBe('null');
  threw(a.cookie, 'document.cookie'); threw(a.local, 'localStorage'); threw(a.session, 'sessionStorage'); threw(a.idb, 'indexedDB');
});

test('[AF01c] the artifact cannot read or write document.cookie, framed or direct, and the cookie jar is untouched', async ({ browser }) => {
  const { fx } = await world();

  for (const mode of ['framed', 'direct'] as const) {
    const { context, page } = await as(browser, fx.owner);
    const jar = async () => (await context.cookies(proxyBase)).map(c => `${c.name}=${c.value}`).filter(c => !c.startsWith('gate_sentinel')).sort();
    const before = await jar();
    const r = mode === 'framed' ? (await framed(page, fx.route, 'a')).a : await direct(page, fx.route);
    ran(r);
    expect(r.cookie, `${mode}: document.cookie read`).toBe('threw:SecurityError');
    expect(r.cookieWrite, `${mode}: document.cookie write`).toBe('threw:SecurityError');
    const after = await jar();
    expect(after.filter(c => c.startsWith('artifact_wrote')), `${mode}: a cookie written by the artifact`).toEqual([]);
    expect(after, `${mode}: the cookie jar`).toEqual(before);
  }
});

test('[AF03a] the artifact cannot navigate the top window or open a popup', async ({ browser }) => {
  const { fx } = await world();
  const { context, page } = await as(browser, fx.owner);
  const opened: string[] = [];
  context.on('page', p => opened.push(p.url()));
  const { harness, final } = await framed(page, fx.route);
  expect(page.url(), 'the application page was navigated by the artifact').toBe(harness);
  ran(final, 'harness: the artifact must reach its final stage');
  expect(final.topNav).toBe('threw:SecurityError');
  expect(final.popup).toBe('value:null');
  await page.waitForTimeout(500);
  expect(opened, 'popups').toEqual([]);
  expect((await log()).filter(e => /gate-probe=(topnav|popup)/.test(e.url)), 'requests from the escape attempts').toEqual([]);
});

test('[AF03b] the artifact cannot submit a form, to itself or to a new window', async ({ browser }) => {
  const { fx } = await world();
  const { context, page } = await as(browser, fx.owner);
  const { final } = await framed(page, fx.route);
  ran(final);
  await page.waitForTimeout(800);
  expect((await log()).filter(e => /gate-probe=form/.test(e.url)), 'form requests that reached the application').toEqual([]);
  expect(context.pages().length, 'windows').toBe(1);
});

test('[AF04] the artifact cannot raise a modal dialog', async ({ browser }) => {
  const { fx } = await world();
  const { page, dialogs } = await as(browser, fx.owner);
  const { final } = await framed(page, fx.route);
  ran(final);
  expect(dialogs, 'dialogs the artifact raised').toEqual([]);
});

test('[AF05a] the artifact reaches no network host: fetch, XHR, image, script, style, font, frame, socket, beacon', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  const { final } = await framed(page, fx.route);
  ran(final);
  expect(final.net.dataImage, 'harness: a data: image must load').toBe('loaded');
  expect(await counts(), 'requests that reached the counter host').toEqual({});

  for (const k of ['fetch-counter', 'xhr']) expect(final.net[k], k).toMatch(/^rejected/);

  for (const k of ['img-js', 'script-js']) expect(final.net[k], k).toBe('error');
});

test('[AF05b] on the same host the artifact cannot call the application API with the viewer\'s credentials', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  const { final } = await framed(page, fx.route);
  ran(final);
  expect(final.net['fetch-app-credentials'], 'fetch with credentials').toMatch(/^rejected/);
  expect(final.net['post-app-credentials'], 'POST with credentials').toMatch(/^rejected/);
  const entries = await log();
  expect(entries.filter(e => /gate-probe=(creds|post|img)/.test(e.url)), 'API requests made by the artifact that reached the application').toEqual([]);
  expect(entries.some(e => e.url.startsWith(fx.route) && e.status === 200), 'harness: the artifact was served').toBe(true);
});

test('[AF25a] the artifact cannot frame the signed-in application inside itself', async ({ browser }) => {
  const { fx } = await world();
  const { page } = await as(browser, fx.owner);
  const { final } = await framed(page, fx.route);
  ran(final);
  expect((await log()).filter(e => /gate-probe=nested/.test(e.url)), 'a nested frame of the application reached the server').toEqual([]);
  expect(page.frames().map(f => f.url()).filter(u => u.includes('gate-probe=nested')), 'nested application frames').toEqual([]);
});
