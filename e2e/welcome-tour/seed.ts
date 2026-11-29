import { expect } from '@playwright/test';
import { type Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';

export const TOUR_PASSWORD = 'Acme-tour-test-4417!';

export type SeededWorld = {
  handbook: string;
  emptySpace: string;
  guidesId: string;
  referenceId: string;
  guidesPageId: string;
  adminCookie: string;
  adminId: string;
};

type ApiOptions = { method?: string; body?: Schema.Json; cookie?: string; principal?: string };

export async function api(origin: string, route: string, options: ApiOptions = {}) {
  const method = options.method ?? 'GET';
  const headers = new Headers({ Origin: origin });
  if (options.cookie) headers.set('Cookie', options.cookie);
  if (options.principal) headers.set('x-sotai-expected-principal', `user:${options.principal}`);

  const init: RequestInit = { method, headers };
  if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
    init.body = JSON.stringify(options.body);
  }

  const response = await fetch(`${origin}${route}`, init);
  expect(response.ok, `${method} ${route}: ${response.status}`).toBe(true);
  return response;
}

export const cookiesOf = (response: Response) => response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');

export async function ensureSeed(origin: string, evidence: string): Promise<SeededWorld> {
  const seedFile = path.join(evidence, 'seed.json');
  if (fs.existsSync(seedFile)) {
    const saved = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
    const adminCookie = cookiesOf(await api(origin, '/api/auth/sign-in/email', {
      method: 'POST',
      body: { email: 'admin@acme.example', password: TOUR_PASSWORD },
    }));
    const adminId = (await (await api(origin, '/api/auth/state', { cookie: adminCookie })).json()).user.id;
    return { ...saved, adminCookie, adminId };
  }

  const adminCookie = cookiesOf(await api(origin, '/api/auth/sign-up/email', {
    method: 'POST',
    body: { email: 'admin@acme.example', name: 'Acme Admin', password: TOUR_PASSWORD },
  }));
  const adminId = (await (await api(origin, '/api/auth/state', { cookie: adminCookie })).json()).user.id;
  const handbook = (await (await api(origin, '/api/spaces', { method: 'POST', body: { name: 'Acme Handbook' }, cookie: adminCookie, principal: adminId })).json()).slug;
  const emptySpace = (await (await api(origin, '/api/spaces', { method: 'POST', body: { name: 'Acme Empty' }, cookie: adminCookie, principal: adminId })).json()).slug;

  const guidesId = (await (await api(origin, '/api/folders', { method: 'POST', body: { parent: handbook, name: 'Guides' }, cookie: adminCookie, principal: adminId })).json()).id;
  const guidesPageId = (await (await api(origin, '/api/pages', { method: 'POST', body: { parent: guidesId, title: 'Guides introduction', kind: 'doc' }, cookie: adminCookie, principal: adminId })).json()).id;

  const referenceId = (await (await api(origin, '/api/folders', { method: 'POST', body: { parent: handbook, name: 'Reference' }, cookie: adminCookie, principal: adminId })).json()).id;
  await api(origin, '/api/pages', { method: 'POST', body: { parent: referenceId, title: 'Reference introduction', kind: 'doc' }, cookie: adminCookie, principal: adminId });

  fs.writeFileSync(seedFile, JSON.stringify({ handbook, emptySpace, guidesId, referenceId, guidesPageId }));
  return { handbook, emptySpace, guidesId, referenceId, guidesPageId, adminCookie, adminId };
}

let userCounter = 0;

export async function freshAccount(
  origin: string,
  seeded: SeededWorld,
  role: 'editor' | 'viewer' = 'editor',
  spaceSlug = seeded.handbook,
): Promise<{ cookie: string; email: string }> {
  userCounter += 1;
  const username = `touruser${Date.now()}_${process.pid}_${userCounter}`;
  const email = `${username}@acme.example`;
  const invite = (await (await api(origin, '/api/invites', {
    method: 'POST',
    body: { email, grants: [] },
    cookie: seeded.adminCookie,
    principal: seeded.adminId,
  })).json()).url;
  const token = new URL(invite).pathname.split('/').pop();
  const cookie = cookiesOf(await api(origin, `/api/invite/${token}/accept`, {
    method: 'POST',
    body: { email, name: `Tour User ${userCounter}`, username, password: TOUR_PASSWORD },
  }));
  const principal = (await (await api(origin, '/api/auth/state', { cookie })).json()).user.id;
  await api(origin, `/api/nodes/${spaceSlug}/grants/user/${principal}`, {
    method: 'PUT',
    body: { role },
    cookie: seeded.adminCookie,
    principal: seeded.adminId,
  });
  return { cookie, email };
}
