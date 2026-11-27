import { afterAll, beforeAll, expect, test } from 'vitest';
import WS from 'ws';
import { principalServer, HEADER } from './expectedPrincipal.acceptance.steps.js';
import * as fixture from './fixture.js';
import * as collab from './collab.js';
import * as notifications from './notifications/socket.js';
import { createShareLink } from './shares.js';
import { createTestSession, endTestSession } from './auth/testSessions.js';
import { query } from './db/pool.js';

let f: Awaited<ReturnType<typeof principalServer>>, base: string;
const clients = new Set<WS>();
beforeAll(async () => {
  f = await principalServer(); collab.initCollab(); collab.attachToServer(f.app.server); notifications.attachToServer(f.app.server);
  base = (await f.app.listen({ host: '127.0.0.1', port: 0 })).replace('http:', 'ws:');
}, 30_000);
afterAll(async () => { for (const client of clients) client.terminate(); await f?.close(); });

function socket(path: string, cookie?: string, declaration?: string) {
  const ws = new WS(base + path, { headers: { origin: 'http://localhost:3000', ...(cookie ? { cookie } : {}), ...(declaration === undefined ? {} : { [HEADER]: declaration }) } });
  clients.add(ws); ws.once('close', () => clients.delete(ws)); return ws;
}
function closed(ws: WS) {
  const frames: string[] = []; ws.on('message', data => frames.push(String(data)));
  return new Promise<{ code: number; reason: string; frames: string[] }>((resolve, reject) => {
    ws.once('error', reject); ws.once('unexpected-response', (_request, response) => { response.resume(); reject(new Error(`HTTP ${response.statusCode} before typed close`)); });
    ws.once('close', (code, reason) => resolve({ code, reason: String(reason), frames }));
  });
}
async function page(kind: 'doc' | 'board' | 'table' = 'doc') { return fixture.createPage({ space: f.space, parentPath: '', title: `Socket ${kind} ${crypto.randomUUID()}`, kind }); }

test.each(['doc', 'board', 'table'] as const)('EP-33 %s mismatch closes before room seed, frames or session registration', async kind => {
  const p = await page(kind); expect(collab.roomDoc(p.id)).toBeUndefined(); const before = await f.counts();
  const result = await closed(socket(`/collab/${p.id}?expectedPrincipal=${encodeURIComponent(`user:${f.a.id}`)}`, f.sb.cookie));
  expect(result).toEqual({ code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH', frames: [] });
  expect(collab.roomDoc(p.id)).toBeUndefined(); expect(collab.isDocSeeded(p.id)).toBe(false);
  expect(await f.counts()).toEqual(before);
  expect(await query('SELECT ydoc FROM page_content WHERE page_id=$1', [p.id])).toEqual([{ ydoc: null }]);
});

test('EP-34 events mismatch admits no registration or notification delivery', async () => {
  const a = notifications.connectionCountForUser(f.a.id), b = notifications.connectionCountForUser(f.b.id);
  const result = await closed(socket(`/events?expectedPrincipal=${encodeURIComponent(`user:${f.a.id}`)}`, f.sb.cookie));
  expect(result).toEqual({ code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH', frames: [] });
  expect(notifications.connectionCountForUser(f.a.id)).toBe(a); expect(notifications.connectionCountForUser(f.b.id)).toBe(b);
});

test.each(['missing', 'empty', 'duplicate', 'header-conflict', 'anonymous'] as const)('EP-23/35 ambiguous or missing socket declaration: %s', async input => {
  const p = await page();
  const queryString = input === 'missing' ? '' : input === 'empty' ? '?expectedPrincipal=' : input === 'duplicate' ? `?expectedPrincipal=user:${f.a.id}&expectedPrincipal=user:${f.a.id}` : input === 'anonymous' ? '?expectedPrincipal=anonymous' : `?expectedPrincipal=user:${f.a.id}`;
  for (const path of [`/collab/${p.id}`, '/events']) {
    const result = await closed(socket(path + queryString, f.sa.cookie, input === 'header-conflict' ? `user:${f.b.id}` : undefined));
    expect(result).toEqual({ code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH', frames: [] });
  }
  expect(collab.roomDoc(p.id)).toBeUndefined();
});

test('EP-38 an accepted events connection remains A and closes when its captured session is revoked', async () => {
  const session = await createTestSession(f.a.id); const ws = socket(`/events?expectedPrincipal=user:${f.a.id}`, session.cookie);
  const messages: string[] = []; ws.on('message', data => messages.push(String(data)));
  await new Promise<void>((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  expect(notifications.openSessionTokens()).toContain(session.token);
  notifications.sendToUser(f.b.id, { type: 'refresh' });
  notifications.sendToUser(f.a.id, { type: 'refresh' });
  await expect.poll(() => messages.length).toBe(1);
  expect(notifications.connectionCountForUser(f.b.id)).toBe(0);
  const finish = closed(ws); await endTestSession(session.token); const result = await finish;
  expect(result.code).toBe(4401); expect(notifications.openSessionTokens()).not.toContain(session.token);
});

test('EP-39 share capability grants no user identity and a resolved cookie cannot bypass its mismatch', async () => {
  const p = await page(); const link = await createShareLink(p.id, f.a.id, 'view', 'http://localhost:3000');
  const path = `/collab/${p.id}?share=${link.id}&expectedPrincipal=anonymous`;
  const guest = socket(path); const received: unknown[] = []; guest.on('message', data => received.push(data));
  await new Promise<void>((resolve, reject) => { guest.once('open', resolve); guest.once('error', reject); });
  await expect.poll(() => received.length).toBeGreaterThan(0); guest.terminate();
  const mismatch = await closed(socket(path, f.sb.cookie)); expect(mismatch.code).toBe(4409); expect(mismatch.frames).toEqual([]);
});
