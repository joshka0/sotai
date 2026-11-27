import { afterAll, afterEach, beforeAll, expect, test, vi } from 'vitest';
import WS from 'ws';
import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as sync from 'y-protocols/sync';
import { principalServer } from './expectedPrincipal.acceptance.steps.js';
import { latch, external, sessionCredential } from './expectedPrincipal.acceptance.credential.steps.js';
import * as identity from './auth/identity.js';
import * as admission from './auth/writeAdmission.js';
import * as socketAdmission from './auth/socketAdmission.js';
import * as live from './auth/liveConnections.js';
import { currentWriteCredential } from './auth/writeCredential.js';
import { endTestSession } from './auth/testSessions.js';
import * as collab from './collab.js';
import * as feed from './notifications/socket.js';
import * as storage from './storage.js';
import * as fixture from './fixture.js';
import { getPool } from './db/pool.js';
import { docs } from './content/roomRegistry.js';

let f: Awaited<ReturnType<typeof principalServer>>, base: string;

const clients = new Set<WS>(),
  pages = new Set<string>();

const gates: ReturnType<typeof latch>[] = [];

const hooks: {
  target: string;
  resolved?: () => Promise<void>;
  checking?: () => Promise<void>;
  prepared?: () => Promise<void>;
  prepareStarts: number;
  serial: number;
  events: { action: string; id: number }[];
} = { target: '', prepareStarts: 0, serial: 0, events: [] };

async function bounded<A>(name: string, promise: Promise<A>, ms = 3000): Promise<A> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`Pending socket call: ${name}`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function pause() {
  const entered = latch(),
    release = latch();

  gates.push(release);

  return {
    entered,
    release,
    wait: async () => {
      entered.release();
      await release.promise;
    },
  };
}

function record(token: string, subscribe: () => () => void) {
  const unwatch = subscribe();

  if (token !== hooks.target) return unwatch;
  const id = ++hooks.serial;
  hooks.events.push({ action: 'register', id });

  return () => {
    hooks.events.push({ action: 'unregister', id });
    unwatch();
  };
}

beforeAll(async () => {
  const resolve = identity.resolveIdentity,
    check = admission.admitCredentialWrite,
    prepare = socketAdmission.prepareSocketAdmission;

  const register = live.registerLiveConnection,
    bind = live.bindToSession;

  vi.spyOn(identity, 'resolveIdentity').mockImplementation(async (...args) => {
    const caller = await resolve(...args);

    if (caller?.credentialId === hooks.target && hooks.resolved) {
      const gate = hooks.resolved;
      hooks.resolved = undefined;
      await gate();
    }

    return caller;
  });
  vi.spyOn(admission, 'admitCredentialWrite').mockImplementation(async (client) => {
    if (currentWriteCredential()?.identity?.credentialId === hooks.target && hooks.checking) {
      const gate = hooks.checking;
      hooks.checking = undefined;
      await gate();
    }

    return check(client);
  });
  vi.spyOn(socketAdmission, 'prepareSocketAdmission').mockImplementation((caller, request, socket, work) =>
    prepare(caller, request, socket, async () => {
      if (caller?.credentialId === hooks.target) hooks.prepareStarts++;
      const activate = await work();

      if (caller?.credentialId === hooks.target && hooks.prepared) {
        const gate = hooks.prepared;
        hooks.prepared = undefined;
        await gate();
      }

      return activate;
    }),
  );
  vi.spyOn(live, 'registerLiveConnection').mockImplementation((connection) => record(connection.sessionToken, () => register(connection)));
  vi.spyOn(live, 'bindToSession').mockImplementation((caller, socket) => record(caller.credentialId, () => bind(caller, socket)));
  f = await principalServer();
  collab.initCollab();
  collab.attachToServer(f.app.server);
  feed.attachToServer(f.app.server);
  base = (await f.app.listen({ host: '127.0.0.1', port: 0 })).replace('http:', 'ws:');
}, 60_000);

afterEach(async () => {
  for (const gate of gates.splice(0)) gate.release();

  for (const client of clients) client.terminate();
  clients.clear();
  hooks.resolved = undefined;
  hooks.checking = undefined;
  hooks.prepared = undefined;

  for (const id of pages) {
    const doc = collab.roomDoc(id);

    if (doc) {
      await bounded('cleanup flushDoc', collab.flushDoc(id)).catch(() => {});
      docs.delete(id);
      doc.destroy();
    }
  }

  pages.clear();
  hooks.events = [];
  hooks.serial = 0;
  hooks.prepareStarts = 0;
});

afterAll(async () => {
  vi.restoreAllMocks();
  await f?.close();
});

async function page() {
  const result = await fixture.createPage({ space: f.space, parentPath: '', title: 'Prepared socket', kind: 'doc' });
  pages.add(result.id);

  return result;
}

function connect(path: string, cookie: string) {
  const ws = new WS(base + path, { headers: { origin: 'http://localhost:3000', cookie } });
  clients.add(ws);
  ws.on('error', () => {});

  return ws;
}

function outcome(ws: WS) {
  const frames: string[] = [];
  let opened = false;

  return new Promise<{ opened: boolean; frames: string[]; status?: number; code?: number }>((resolve) => {
    ws.on('message', (data) => frames.push(String(data)));
    ws.once('open', () => {
      opened = true;
      resolve({ opened, frames });
    });
    ws.once('unexpected-response', (_req, response) => {
      response.resume();
      resolve({ opened, frames, status: response.statusCode });
      ws.terminate();
    });
    ws.once('close', (code) => resolve({ opened, frames, code }));
  });
}

test.each([
  ['collab', 'resolved'],
  ['events', 'resolved'],
  ['collab', 'checking'],
  ['events', 'checking'],
  ['collab', 'prepared'],
  ['events', 'prepared'],
] as const)('EP-82/83 %s revocation while %s never activates application delivery', async (kind, phase) => {
  const p = await page(),
    credential = await sessionCredential(f.a),
    gate = pause();

  hooks.target = credential.token;
  hooks[phase] = gate.wait;
  const before = await f.counts();

  const ws = connect(`${kind === 'collab' ? `/collab/${p.id}` : '/events'}?expectedPrincipal=user:${f.a.id}`, credential.headers.cookie),
    result = outcome(ws);

  await bounded(`${phase} fixture`, gate.entered.promise);

  if (phase !== 'resolved') expect(hooks.events[0]).toEqual({ action: 'register', id: 1 });
  await endTestSession(credential.token);
  gate.release.release();
  const refused = await bounded('canceled upgrade', result);
  expect(refused.opened).toBe(false);
  expect(refused.frames).toEqual([]);

  if (refused.status !== undefined) expect(refused.status).toBe(401);
  expect(feed.connectionCountForUser(f.a.id)).toBe(0);
  expect(live.closeSessionConnections(credential.token)).toBe(0);

  if (phase !== 'prepared') {
    expect(hooks.prepareStarts).toBe(0);
    expect(collab.roomDoc(p.id)).toBeUndefined();
    expect(collab.isDocSeeded(p.id)).toBe(false);
    expect((await external('SELECT ydoc FROM page_content WHERE page_id=$1', [p.id])).rows).toEqual([{ ydoc: null }]);
    expect(await f.counts()).toEqual(before);
  }
});

test.each(['collab', 'events'] as const)('EP-83 %s pending watcher overlaps live registration and leaves no revocation gap', async (kind) => {
  const p = await page(),
    credential = await sessionCredential(f.a);

  hooks.target = credential.token;
  const ws = connect(`${kind === 'collab' ? `/collab/${p.id}` : '/events'}?expectedPrincipal=user:${f.a.id}`, credential.headers.cookie);
  expect((await bounded('live upgrade', outcome(ws))).opened).toBe(true);
  expect(hooks.events.slice(0, 3)).toEqual([
    { action: 'register', id: 1 },
    { action: 'register', id: 2 },
    { action: 'unregister', id: 1 },
  ]);
  const closed = new Promise<number>((resolve) => ws.once('close', resolve));
  await endTestSession(credential.token);
  expect(await bounded('live session close', closed)).toBe(4401);
  expect(live.closeSessionConnections(credential.token)).toBe(0);
});

test('EP-75/83 an update accepted before revocation still persists after the socket credential ends', async () => {
  const p = await page(),
    credential = await sessionCredential(f.a);

  hooks.target = credential.token;

  const doc = new Y.Doc(),
    ws = connect(`/collab/${p.id}?expectedPrincipal=user:${f.a.id}`, credential.headers.cookie);

  ws.binaryType = 'arraybuffer';
  ws.on('message', (data) => {
    if (!(data instanceof ArrayBuffer)) throw new Error('socket fixture expected a binary frame');
    const decoder = decoding.createDecoder(new Uint8Array(data));

    if (decoding.readVarUint(decoder) !== 0) return;
    const reply = encoding.createEncoder();
    encoding.writeVarUint(reply, 0);
    sync.readSyncMessage(decoder, reply, doc, 'server');

    if (encoding.length(reply) > 1) ws.send(encoding.toUint8Array(reply));
  });
  await bounded(
    'accepted socket',
    new Promise<void>((resolve, reject) => {
      ws.once('open', resolve);
      ws.once('error', reject);
    }),
  );
  const hello = encoding.createEncoder();
  encoding.writeVarUint(hello, 0);
  sync.writeSyncStep1(hello, doc);
  ws.send(encoding.toUint8Array(hello));
  await expect.poll(() => doc.getText('content').length).toBeGreaterThan(0);
  const row = await getPool().connect();
  await row.query('BEGIN');
  await row.query('SELECT 1 FROM page_content WHERE page_id=$1 FOR UPDATE', [p.id]);
  let unlocked = false;

  try {
    const marker = 'Accepted update survives revocation';
    doc.getText('content').insert(doc.getText('content').length, `\n${marker}`);
    const update = encoding.createEncoder();
    encoding.writeVarUint(update, 0);
    sync.writeUpdate(update, Y.encodeStateAsUpdate(doc));
    ws.send(encoding.toUint8Array(update));
    await expect.poll(() => collab.getLiveText(p.id)).toContain(marker);
    const revoking = endTestSession(credential.token);
    await expect.poll(async () => (await external('SELECT 1 FROM sessions WHERE token=$1', [credential.token])).rows.length).toBe(0);
    await row.query('COMMIT');
    unlocked = true;
    await revoking;
    await bounded('accepted update flush after revocation', collab.flushDoc(p.id));
    expect(await storage.readFreshDocBody(p.id)).toContain(marker);
  } finally {
    if (!unlocked) await row.query('ROLLBACK');
    row.release();
    doc.destroy();
  }
});
