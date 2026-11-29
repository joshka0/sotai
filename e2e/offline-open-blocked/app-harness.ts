// Fixtures for the real-app cases: reset, sign-in and server pages over HTTP.
import { expect, type BrowserContext } from '@playwright/test';
import { captureSessionOwner, cookieWriteHeaders } from '../principal-fixture.ts';
import { base, control, bootstrapEmail, password } from './env.js';

export interface Actor { id: string; email: string; cookie: string }

export async function reset() {
  const r = await fetch(`${control}/reset`, { method: 'POST', signal: AbortSignal.timeout(200_000) });
  expect(r.status, `instance reset failed: ${(await r.text()).slice(0, 300)}`).toBe(200);
}

const cookieOf = (headers: Headers) => headers.getSetCookie().map(raw => raw.split(';')[0]).join('; ');

async function http(path: string, method: string, body: unknown, cookie: string) {
  const headers: Record<string, string> = { Origin: base, Accept: 'application/json', Cookie: cookie, ...cookieWriteHeaders(cookie, method) };

  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(new URL(path, base), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15_000) });
  const text = await r.text();
  expect(r.status, `${method} ${path}: ${text.slice(0, 200)}`).toBeLessThan(300);

  return JSON.parse(text);
}

/** The bootstrap address signs up once and becomes the instance admin. */
export async function admin(): Promise<Actor> {
  const r = await fetch(`${base}/api/auth/sign-up/email`, { method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: bootstrapEmail, password, name: 'Blocked Admin' }) });

  expect(r.status, 'bootstrap sign-up').toBe(200);
  const cookie = cookieOf(r.headers);
  const users = (await http('/api/users', 'GET', undefined, cookie)).users as Array<{ id: string; email: string }>;
  const id = users.find(u => u.email === bootstrapEmail)!.id;
  captureSessionOwner(cookie, id);

  return { id, email: bootstrapEmail, cookie };
}

export async function space(a: Actor): Promise<string> {
  const created = await http('/api/spaces', 'POST', { name: 'Blocked Upgrade Gate' }, a.cookie);

  return String(created.id ?? created.slug);
}

export async function docPage(a: Actor, spaceId: string, title: string): Promise<string> {
  return String((await http('/api/pages', 'POST', { parent: spaceId, title, kind: 'doc' }, a.cookie)).id);
}

export async function signedIn(context: BrowserContext, a: Actor) {
  await context.addCookies(a.cookie.split('; ').map(pair => {
    const eq = pair.indexOf('=');

    return { name: pair.slice(0, eq), value: pair.slice(eq + 1), url: base };
  }));
}
