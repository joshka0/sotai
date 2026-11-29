import { browserWebSocket } from './auth/testSocket.js';
import { WebSocket } from 'ws';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { attachToServer } from './notifications/socket.js';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createUser, createSpace, createPage, setMembership } from './fixture.js';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import { createTestSession } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { registerAuthorizationRoutes } from './authorization/routes.js';
import { registerPageTimerRoutes } from './pageTimerRoutes.js';
import { __resetTimersForTests } from './pageTimer.js';
import { HttpError } from './errors.js';

const app = Fastify();

let teardown: () => Promise<void>;

let slug: string;

beforeAll(async () => {
  teardown = await setUpTestSchema();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((error, _request, reply) => reply.status(error instanceof HttpError ? error.status : 500).send({ error: error instanceof Error ? error.message : 'internal error' }));
  await app.register(cookie);
  await app.register(registerAuthorizationRoutes);
  await app.register(async scope => {
    scope.addHook('onRequest', requireIdentity);
    registerPageTimerRoutes(scope);
  });
  attachToServer(app.server);
  await app.listen({ port: 0, host: '127.0.0.1' });
});

afterAll(async () => {
  await app.close();
  __resetTimersForTests();

  if (slug) await deleteTestSpace(slug);
  await teardown();
});

it('shows Former member on page and space timers after their starter is removed', async () => {
  const admin = await createUser({ email: 'timer-admin@example.com', name: 'Timer administrator', isAdmin: true });
  const starter = await createUser({ email: 'timer-starter@example.com', name: 'Timer starter', isAdmin: false });
  const adminHeaders = (await createTestSession(admin.id)).headers;
  const starterHeaders = (await createTestSession(starter.id)).headers;
  slug = (await createSpace('Timer removal', starter.id)).slug;
  await setMembership(slug, admin.id, 'admin');
  const page = await createPage({ space: slug, parentPath: '', title: 'Timer', kind: 'doc' });
  const routes = [`/api/pages/${page.id}/timer`, `/api/spaces/${slug}/timer`];
  const address = app.server.address();

  if (!address || typeof address === 'string') throw new Error('missing test listener');
  const socket = new (browserWebSocket(adminHeaders))(`ws://127.0.0.1:${address.port}/events`);
  const frames: string[] = [];
  socket.on('message', data => { frames.push(String(data)); });
  await once(socket, 'open');

  try {
  for (const url of routes) {
    const started = await app.inject({ method: 'POST', url, headers: starterHeaders, payload: { action: 'start', durationMs: 300_000 } });
    expect(started.statusCode).toBe(200);
    expect(started.json().timer.startedByName).toBe('Timer starter');
  }

  const removed = await app.inject({ method: 'DELETE', url: `/api/users/${starter.id}`, headers: adminHeaders });
  expect(removed.statusCode).toBe(204);
  const until = Date.now() + 2000;

  while (frames.filter(frame => frame.includes('Former member')).length < 2 && Date.now() < until) await delay(10);
  expect(frames.filter(frame => frame.includes('Former member'))).toHaveLength(2);
  expect(frames.filter(frame => frame.includes('Timer starter'))).toHaveLength(2);

  for (const url of routes) {
    const read = await app.inject({ method: 'GET', url, headers: adminHeaders });
    expect(read.statusCode).toBe(200);
    expect(read.json().timer.startedByName).toBe('Former member');
    expect(read.json().timer).not.toHaveProperty('startedByUserId');
    const paused = await app.inject({ method: 'POST', url, headers: adminHeaders, payload: { action: 'pause' } });
    expect(paused.statusCode).toBe(200);
    expect(paused.json().timer.startedByName).toBe('Former member');
  }
  } finally {
    socket.close();
    await once(socket, 'close');
  }
});
