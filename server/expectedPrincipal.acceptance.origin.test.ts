import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import WS from 'ws';
import { request as httpRequest } from 'node:http';
import { randomBytes } from 'node:crypto';

const hooks = vi.hoisted(() => ({ identityLookups: 0 }));

vi.mock('./auth/identity.js', async (original) => {
  const actual = await original<typeof import('./auth/identity.js')>();

  return {
    ...actual,
    resolveIdentity: (...args: Parameters<typeof actual.resolveIdentity>) => {
      hooks.identityLookups++;

      return actual.resolveIdentity(...args);
    },
  };
});

const { principalServer } = await import('./expectedPrincipal.acceptance.steps.js');

const fixture = await import('./fixture.js');

const collab = await import('./collab.js');

const notifications = await import('./notifications/socket.js');

const { createShareLink } = await import('./shares.js');

let f: Awaited<ReturnType<typeof principalServer>>, base: string, pageId: string;

const clients = new Set<WS>();

beforeAll(async () => {
  f = await principalServer();
  pageId = (await fixture.createPage({ space: f.space, parentPath: '', title: 'Origin admission', kind: 'doc' })).id;
  collab.initCollab();
  collab.attachToServer(f.app.server);
  notifications.attachToServer(f.app.server);
  base = (await f.app.listen({ host: '127.0.0.1', port: 0 })).replace('http:', 'ws:');
}, 30_000);

afterAll(async () => {
  for (const client of clients) client.terminate();
  await f?.close();
});

function connect(path: string, declaration: string, origin?: string, cookie = f.sb.cookie, extras: Record<string, string> = {}) {
  const url = new URL(base + path);
  url.searchParams.set('expectedPrincipal', declaration);
  const ws = new WS(url, { headers: { ...extras, ...(cookie ? { cookie } : {}), ...(origin === undefined ? {} : { origin }) } });
  clients.add(ws);
  ws.once('close', () => clients.delete(ws));
  ws.on('error', () => {});

  return ws;
}

function repeatedOrigin(path: string, declaration: string, origins: string[]) {
  const url = new URL((base + path).replace('ws:', 'http:'));
  url.searchParams.set('expectedPrincipal', declaration);

  return new Promise<{ status?: number; opened: boolean; frames: string[] }>((resolve, reject) => {
    const req = httpRequest(url, {
      headers: [
        'Cookie',
        f.sb.cookie,
        ...origins.flatMap((origin) => ['Origin', origin]),
        'Connection',
        'Upgrade',
        'Upgrade',
        'websocket',
        'Sec-WebSocket-Version',
        '13',
        'Sec-WebSocket-Key',
        randomBytes(16).toString('base64'),
      ],
    });

    req.once('response', (response) => {
      response.resume();
      resolve({ status: response.statusCode, opened: false, frames: [] });
    });
    req.once('upgrade', (_response, socket) => {
      socket.destroy();
      resolve({ opened: true, frames: [] });
    });
    req.once('error', reject);
    req.end();
  });
}

function outcome(ws: WS) {
  let opened = false;
  const frames: string[] = [];

  return new Promise<{ status?: number; code?: number; reason?: string; opened: boolean; frames: string[] }>((resolve) => {
    ws.once('open', () => {
      opened = true;
    });
    ws.on('message', (data) => frames.push(String(data)));
    ws.once('unexpected-response', (_req, response) => {
      response.resume();
      resolve({ status: response.statusCode, opened, frames });
      ws.terminate();
    });
    ws.once('close', (code, reason) => resolve({ code, reason: String(reason), opened, frames }));
  });
}

const origins: { name: string; origin?: string | string[]; extras?: Record<string, string> }[] = [
  { name: 'sibling', origin: 'http://sibling.localhost:3000' },
  {
    name: 'absent, despite spoofed alternatives',
    extras: { referer: 'http://localhost:3000/', 'x-forwarded-host': 'localhost:3000', 'x-forwarded-proto': 'http' },
  },
  { name: 'null', origin: 'null' },
  { name: 'malformed', origin: 'not an origin' },
  { name: 'comma joined', origin: 'http://localhost:3000,http://localhost:3000' },
  { name: 'repeated', origin: ['http://localhost:3000', 'http://localhost:3000'] },
  { name: 'wrong scheme', origin: 'https://localhost:3000' },
  { name: 'wrong port', origin: 'http://localhost:3001' },
  { name: 'wrong subdomain', origin: 'http://app.localhost:3000' },
  {
    name: 'foreign with trusted forwarded headers',
    origin: 'https://foreign.example',
    extras: { 'x-forwarded-host': 'localhost:3000', 'x-forwarded-proto': 'http' },
  },
];

test.each(origins)('EP-61/62/63 $name rejects both principal declarations before identity lookup', async (row) => {
  const before = await f.counts();
  const connections = notifications.connectionCountForUser(f.b.id);

  for (const path of [`/collab/${pageId}`, '/events'])
    for (const principal of [f.a.id, f.b.id]) {
      hooks.identityLookups = 0;

      const result = Array.isArray(row.origin)
        ? await repeatedOrigin(path, `user:${principal}`, row.origin)
        : await outcome(connect(path, `user:${principal}`, row.origin, f.sb.cookie, row.extras));

      expect(result).toEqual({ status: 403, opened: false, frames: [] });
      expect(hooks.identityLookups).toBe(0);
    }

  expect(await f.counts()).toEqual(before);
  expect(collab.roomDoc(pageId)).toBeUndefined();
  expect(notifications.connectionCountForUser(f.b.id)).toBe(connections);
});

test.each(['collab', 'events'] as const)('EP-65 trusted Origin preserves the typed %s mismatch', async (kind) => {
  hooks.identityLookups = 0;
  const path = kind === 'events' ? '/events' : `/collab/${pageId}`;
  expect(await outcome(connect(path, `user:${f.a.id}`, 'http://localhost:3000'))).toEqual({
    code: 4409,
    reason: 'EXPECTED_PRINCIPAL_MISMATCH',
    opened: true,
    frames: [],
  });
  expect(hooks.identityLookups).toBeGreaterThan(0);
  expect(collab.roomDoc(pageId)).toBeUndefined();
});

test.each(['collab', 'events'] as const)('EP-64 trusted Origin alone grants no %s authority', async (kind) => {
  const path = kind === 'events' ? '/events' : `/collab/${pageId}`;
  expect((await outcome(connect(path, 'anonymous', 'http://localhost:3000', ''))).status).toBe(401);
});

test('EP-64 trusted Origin keeps a matching feed and anonymous share room usable', async () => {
  const feed = connect('/events', `user:${f.b.id}`, 'http://localhost:3000');
  await new Promise<void>((resolve, reject) => {
    feed.once('open', resolve);
    feed.once('error', reject);
  });
  expect(notifications.connectionCountForUser(f.b.id)).toBe(1);
  feed.terminate();
  const share = await createShareLink(pageId, f.a.id, 'view', 'http://localhost:3000');
  const guest = connect(`/collab/${pageId}?share=${share.id}`, 'anonymous', 'http://localhost:3000', '');
  const frames: unknown[] = [];
  guest.on('message', (data) => frames.push(data));
  await new Promise<void>((resolve, reject) => {
    guest.once('open', resolve);
    guest.once('error', reject);
  });
  await expect.poll(() => frames.length).toBeGreaterThan(0);
  guest.terminate();
});
