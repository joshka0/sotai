import Fastify from 'fastify';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { setUpTestSchema } from './db/testSchema.js';
import * as fixture from './fixture.js';
import { registerRoutes } from './routes.js';
import { sessionCookieFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import cookie from '@fastify/cookie';

let teardown: () => Promise<void>;

const app = Fastify();

let headers: { cookie: string };

let space: string;

beforeAll(async () => {
  teardown = await setUpTestSchema();
  const user = await fixture.createUser({ email: 'download@example.com', name: 'Reader', isAdmin: false });
  space = (await fixture.createSpace('Download names', user.id)).slug;
  headers = { cookie: await sessionCookieFor(user.id) };
  await app.register(cookie);
  app.addHook('onRequest', requireIdentity);
  registerRoutes(app);
  await app.ready();
});

afterAll(async () => { await app.close(); await teardown(); });

it.each(['pdf', 'docx', 'xlsx', 'pptx'])('downloads a %s file with exactly one extension', async ext => {
  const bytes = Buffer.from(ext === 'pdf' ? '%PDF-1.4\n%%EOF' : 'PK\x03\x04example');
  const page = await fixture.uploadFilePage(space, '', `text.${ext}`, `.${ext}`, bytes);
  const response = await app.inject({ method: 'GET', url: `/api/pages/${page.id}/file?download=1`, headers });
  expect(response.statusCode).toBe(200);
  expect(response.headers['content-disposition']).toBe(`attachment; filename="text.${ext}"; filename*=UTF-8''text.${ext}`);
  expect(response.rawPayload).toEqual(bytes);
});
