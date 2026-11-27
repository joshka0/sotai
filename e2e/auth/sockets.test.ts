import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import assert from 'node:assert/strict';
import { afterEach, beforeEach } from 'vitest';
import * as api from './client.js';
import { gate } from './fixtures.js';
import { sessionDeclaration } from '../principal-fixture.ts';

beforeEach(async () => { await api.reset(); });

const sockets = new Set<WebSocket>();

afterEach(() => { for (const socket of sockets) socket.terminate(); sockets.clear(); });

async function connect(path: string, owner: api.Actor, cookie = owner.cookie) {
  const expectedPrincipal = sessionDeclaration(owner.cookie);
  assert.ok(expectedPrincipal, 'socket fixture must retain its captured session owner');
  const url = new URL(path, api.base.replace('http:', 'ws:'));
  url.searchParams.set('expectedPrincipal', expectedPrincipal);
  const socket = new WebSocket(url, { headers: { Origin: new URL(api.base).origin, ...(cookie ? { Cookie: cookie } : {}) }, handshakeTimeout: 3000 });
  sockets.add(socket);
  let frames = 0;
  socket.on('message', () => { frames += 1; });

  const closed = new Promise<{ code: number; reason: string; frames: number }>(resolve => {
    socket.once('close', (code, reason) => resolve({ code, reason: String(reason), frames }));
  });

  return new Promise<{ socket: WebSocket; status: number; closed: typeof closed }>((resolve, reject) => {
    socket.once('open', () => resolve({ socket, status: 101, closed }));
    socket.once('unexpected-response', (_req, response) => { response.resume(); socket.terminate(); resolve({ socket, status: response.statusCode ?? 0, closed }); });
    socket.once('error', err => { if (!String(err.message).includes('closed before the connection was established')) reject(err); });
  });
}

for (const kind of ['collaboration', 'notification']) for (const credential of ['missing', 'made-up', 'expired']) gate(31, `${kind} socket refuses ${credential} session`, async () => {
  if (credential === 'expired') await api.reset({ shortSession: true });
  const a = await api.admin(); const pageId = kind === 'collaboration' ? await api.socketPage(a) : '';
  const path = kind === 'collaboration' ? api.routes.collab(pageId) : api.routes.events;
  const positive = await connect(path, a);
  assert.equal(positive.status, 101, 'valid session must open this same socket');
  positive.socket.terminate();

  if (credential === 'expired') await delay(api.limits.sessionWaitMs);
  const cookie = credential === 'missing' ? '' : credential === 'made-up' ? a.cookie.replace(/=[^;]*/g, '=made-up-session') : a.cookie;
  const denied = await connect(path, a, cookie);
  assert.equal(denied.status, 101);
  assert.deepEqual(await Promise.race([denied.closed, delay(api.limits.socketCloseMs).then(() => null)]), { code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH', frames: 0 }, 'invalid session must receive the typed refusal without application frames');
});

for (const kind of ['collaboration', 'notification']) for (const action of ['sign-out', 'disable']) gate(32, `${action} closes an open ${kind} socket`, async () => {
  const a = await api.admin(); const m = await api.member(a);
  const pageId = kind === 'collaboration' ? await api.socketPage(a, { actor: m, role: 'editor' }) : '';
  const path = kind === 'collaboration' ? api.routes.collab(pageId) : api.routes.events;
  const connected = await connect(path, m);
  assert.equal(connected.status, 101);
  const closed = once(connected.socket, 'close');

  if (action === 'sign-out') api.success(await api.http(api.routes.logout, 'POST', {}, { cookie: m.cookie }), 'socket owner signs out');
  else api.success(await api.updateUser(a, m.id, { disabled: true }), 'disable socket owner');
  const result = await Promise.race([closed.then(() => true), delay(api.limits.socketCloseMs).then(() => false)]);
  assert.ok(result, 'server must close the open socket within 3.5 seconds');
  assert.equal(connected.socket.readyState, WebSocket.CLOSED);
  const denied = await connect(path, m);
  assert.equal(denied.status, 101);
  assert.deepEqual(await Promise.race([denied.closed, delay(api.limits.socketCloseMs).then(() => null)]), { code: 4409, reason: 'EXPECTED_PRINCIPAL_MISMATCH', frames: 0 }, 'revoked session must receive the typed refusal without application frames');
});

for (const path of api.routes.removed) gate(33, `removed route ${path} answers 404`, async () => {
  const method = path.endsWith('/setup') ? 'POST' : 'GET';
  const body = method === 'POST' ? { email: 'legacy@example.com', password: api.password, name: 'Legacy User' } : undefined;
  assert.equal((await api.http(path, method, body)).status, 404, 'removed endpoint must be absent, not disabled by configuration');
});
