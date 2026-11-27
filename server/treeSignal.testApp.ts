import { browserWebSocket } from './auth/testSocket.js';
import type { TestSession } from './auth/testSessions.js';
/**
 * Shared fixture of the tree-signal tests (treeSignal*.test.ts): the Fastify app, a
 * real HTTP server with the real `/events` socket, `ws` clients carrying a session
 * cookie, the four people and their sessions, and the space factory. None of these
 * tests uses `vi.mock`.
 */
import * as http from 'node:http';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as WS from 'ws';
import * as authStore from './fixture.js';
import { setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import * as notificationSocket from './notifications/socket.js';
import { registerRoutes } from './routes.js';
import * as storage from './fixture.js';
import { startTreeSignal, stopTreeSignal } from './treeSignal.js';
import type { User } from '../shared/contracts.js';
import { requireIdentity } from './auth/identity.js';
import { createTestSession } from './auth/testSessions.js';

export const QUIET_MS = 100;

export const BUSY_QUIET_MS = 250;

export const MAX_WAIT_MS = 600;

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export interface TreeFrame {
  type: string;
  space: string;
  v: number;
}

export interface EventsClient {
  /** Every non-ping frame, in arrival order. */
  frames: unknown[];
  /** The raw text of every frame — for "this string never appeared on the wire". */
  raw: string[];
  framesFor(space: string): TreeFrame[];
  waitForFrame(space: string, count?: number, timeoutMs?: number): Promise<void>;
  close(): void;
}

export async function openEvents(port: number, token: TestSession): Promise<EventsClient> {
  const headers = token.headers;

  return new Promise((resolve, reject) => {
    const ws = new (browserWebSocket(headers))(`ws://127.0.0.1:${port}/events`);
    const frames: unknown[] = [];
    const raw: string[] = [];

    const client: EventsClient = {
      frames,
      raw,
      framesFor: (space) => frames.filter((f): f is TreeFrame => (f as TreeFrame).type === 'tree' && (f as TreeFrame).space === space),
      waitForFrame: async (space, count = 1, timeoutMs = 5000) => {
        const deadline = Date.now() + timeoutMs;

        while (Date.now() < deadline) {
          if (client.framesFor(space).length >= count) return;
          await sleep(10);
        }

        throw new Error(`no ${count} tree frame(s) for ${space} within ${timeoutMs} ms (got ${client.framesFor(space).length})`);
      },
      close: () => ws.close(),
    };

    ws.on('message', (data) => {
      const text = String(data);
      raw.push(text);
      const parsed = JSON.parse(text) as { type: string };

      if (parsed.type !== 'ping') frames.push(parsed);
    });
    ws.on('open', () => resolve(client));
    ws.on('error', reject);
    ws.on('unexpected-response', (_req, res) => reject(new Error(`upgrade refused: ${res.statusCode}`)));
  });
}

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

export interface TreeSignalFixture {
  teardownSchema: () => Promise<void>;
  app: FastifyInstance;
  server: http.Server;
  editorA: User; // member (editor) — the one who makes REST changes
  viewerB: User; // member (viewer)
  stranger: User; // member of nothing
  admin: User; // instance admin, for the trash restore
  sessionA: TestSession;
  sessionB: TestSession;
  sessionStranger: TestSession;
  clients: EventsClient[];
  /** Opens an `/events` client with a session token; the afterEach of the test file closes it. */
  connect: (token: TestSession) => Promise<EventsClient>;
  /** A fresh private space with A (editor) and B (viewer) as members; the creation noise is waited out and cleared. */
  makeSpace: (label: string, observers: EventsClient[]) => Promise<string>;
}

/** The per-file schema, the people, the app, the server and the tree-signal listener. */
export async function setUpTreeSignalFixture(): Promise<TreeSignalFixture> {
  const teardownSchema = await setUpTestSchema();
  const stamp = Date.now();
  const editorA = await authStore.createUser({ email: `ts-a-${stamp}@t.local`, name: 'Alice Editor', isAdmin: false });
  const viewerB = await authStore.createUser({ email: `ts-b-${stamp}@t.local`, name: 'Bob Viewer', isAdmin: false });
  const stranger = await authStore.createUser({ email: `ts-n-${stamp}@t.local`, name: 'Nina Stranger', isAdmin: false });
  const admin = await authStore.createUser({ email: `ts-adm-${stamp}@t.local`, name: 'Root Admin', isAdmin: true });
  const sessionA = await createTestSession(editorA.id);
  const sessionB = await createTestSession(viewerB.id);
  const sessionStranger = await createTestSession(stranger.id);

  const app = await buildApp();
  const server = http.createServer();
  notificationSocket.attachToServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  // The same shape as production, scaled down ~10x so the assertions stay quick: calm quiet window, longer busy quiet window, throttled progress flushes.
  await startTreeSignal({ quietMs: QUIET_MS, busyQuietMs: BUSY_QUIET_MS, maxWaitMs: MAX_WAIT_MS, minGapMs: 300, maxGapMs: 1500, calmMs: 3000 });

  const clients: EventsClient[] = [];

  async function connect(token: TestSession): Promise<EventsClient> {
    const client = await openEvents(port, token);
    clients.push(client);

    return client;
  }

  async function makeSpace(label: string, observers: EventsClient[]): Promise<string> {
    const info = await storage.createSpace(`Tree Signal ${label} ${Date.now()}`, editorA.id);
    await authStore.setMembership(info.slug, editorA.id, 'admin');
    await authStore.setMembership(info.slug, viewerB.id, 'viewer');
    await sleep(QUIET_MS * 4);

    for (const observer of observers) {
      observer.frames.length = 0;
      observer.raw.length = 0;
    }

    return info.slug;
  }

  return { teardownSchema, app, server, editorA, viewerB, stranger, admin, sessionA, sessionB, sessionStranger, clients, connect, makeSpace };
}

/** Stops the tree-signal listener and the server, closes the app and drops the schema. */
export async function tearDownTreeSignalFixture(fixture: Pick<TreeSignalFixture, 'app' | 'server' | 'teardownSchema'>): Promise<void> {
  await stopTreeSignal();
  fixture.server.closeAllConnections?.();
  await new Promise<void>((resolve) => fixture.server.close(() => resolve()));
  await fixture.app.close();
  await fixture.teardownSchema();
}
