// The people, spaces and pages of a spec file, created through the public API, and the readers of what the
// Activity routes answer. It speaks HTTP only; the database is the Stack's (harness.ts).
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { BASE, BOOTSTRAP_EMAIL } from './env.ts';
import { unique, until, type Stack } from './harness.ts';

export const PASSWORD = 'Activity-gate-pw-5521!';

export interface Wire { status: number; body: any; text: string; headers: Headers }

export interface Auth { cookie?: string; token?: string }

export interface Person { id: string; email: string; name: string; cookie: string }

export interface ActivityItem { id: string; at: string; actor: { id: string; name: string; email: string } | null; action: string; target: string | null; meta: Record<string, unknown> | null }

export interface ActivityList { items: ActivityItem[]; nextCursor: string | null }

/** The people, spaces and pages of a spec file, created through the public API. */
export class World {
  admin!: Person;
  /** A cookie write must declare the person who holds the session (ADR expected principal). */
  private owners = new Map<string, string>();
  snapshot() { return { admin: this.admin, owners: [...this.owners] }; }
  restore(saved: { admin: Person; owners: [string, string][] }) { this.admin = saved.admin; this.owners = new Map(saved.owners); }
  constructor(readonly stack: Stack) {}
  get base() { return this.stack.base; }

  async http(route: string, method = 'GET', body?: unknown, auth: Auth = {}, extra: Record<string, string> = {}, timeoutMs = 20_000): Promise<Wire> {
    const headers: Record<string, string> = { Origin: this.base, Accept: 'application/json', ...extra };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
    const owner = auth.cookie && !auth.token && method !== 'GET' ? this.owners.get(auth.cookie) : undefined;

    if (owner) headers['x-sotai-expected-principal'] = `user:${owner}`;

    if (body !== undefined) headers['Content-Type'] = 'application/json';
    // base + route, not new URL(route, base): the route '//api/...' is a path here, not a host
    const response = await fetch(new URL(this.base + route), { method, headers, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    const text = await response.text();
    let parsed: any = null;

    try { parsed = JSON.parse(text); } catch { /* not JSON */ }

    return { status: response.status, body: parsed, text, headers: response.headers };
  }
  /** Fixture setup only: waits out the rate limiter instead of failing. */
  async setup(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
    for (let attempt = 0; ; attempt++) {
      const wire = await this.http(route, method, body, auth, {}, 120_000); // a loaded machine answers slowly: fixtures wait

      if (wire.status !== 429 || attempt === 4) return wire;
      const seconds = Number(wire.headers.get('x-retry-after') ?? wire.headers.get('retry-after') ?? 10);
      await delay(Math.min(Math.max(seconds, 1), 70) * 1000);
    }
  }
  ok(wire: Wire, label: string) {
    assert.ok(wire.status >= 200 && wire.status < 300, `${label}: expected 2xx, got ${wire.status} ${wire.text.slice(0, 300)}`);

    return wire.body;
  }
  private cookieOf(wire: Wire) { return wire.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '); }
  private async userOf(cookie: string) {
    return this.ok(await this.setup('/api/auth/state', 'GET', undefined, { cookie }), 'auth state').user as { id: string; name: string; email: string };
  }

  async bootstrap(): Promise<Person> {
    const wire = await this.setup('/api/auth/sign-up/email', 'POST', { email: BOOTSTRAP_EMAIL, name: 'Dana Whitfield', password: PASSWORD });
    this.ok(wire, 'bootstrap admin sign-up');
    const cookie = this.cookieOf(wire);
    assert.ok(cookie, 'sign-up must set a cookie');
    const user = await this.userOf(cookie);
    this.owners.set(cookie, user.id);
    this.admin = { id: user.id, email: user.email, name: user.name, cookie };

    return this.admin;
  }
  /** A new active user by invitation. */
  async person(label: string): Promise<Person> {
    const tag = unique();
    const email = `${label}-${tag}@example.com`;
    const name = `${label[0]!.toUpperCase()}${label.slice(1)} Ostrander ${tag}`;
    const username = `${label}${tag}`.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
    const invite = this.ok(await this.setup('/api/invites', 'POST', { email, grants: [] }, { cookie: this.admin.cookie }), 'invite');
    const token = new URL(invite.url, this.base).pathname.split('/').at(-1)!;
    const wire = await this.setup(`/api/invite/${token}/accept`, 'POST', { email, name, password: PASSWORD, username });
    this.ok(wire, 'accept invite');
    const cookie = this.cookieOf(wire);
    assert.ok(cookie, 'accept must set a cookie');
    const user = await this.userOf(cookie);
    this.owners.set(cookie, user.id);

    return { id: user.id, email, name, cookie };
  }
  /** An active instance admin who is a member of no space. */
  async otherAdmin(label = 'second'): Promise<Person> {
    const person = await this.person(label);
    this.ok(await this.setup(`/api/users/${person.id}`, 'PATCH', { isAdmin: true }, { cookie: this.admin.cookie }), 'promote to instance admin');

    return person;
  }
  async signIn(person: Person): Promise<Person> {
    const wire = await this.setup('/api/auth/sign-in/email', 'POST', { email: person.email, password: PASSWORD });
    this.ok(wire, 'sign in');
    const cookie = this.cookieOf(wire);
    this.owners.set(cookie, person.id);

    return { ...person, cookie };
  }
  async space(name: string): Promise<{ id: string; slug: string; name: string }> {
    const body = this.ok(await this.setup('/api/spaces', 'POST', { name }, { cookie: this.admin.cookie }), 'create space');
    const id = String(body.id ?? body.slug);
    const slug = String(body.slug ?? (await this.setup('/api/spaces', 'GET', undefined, { cookie: this.admin.cookie })).body?.spaces?.find((s: any) => s.id === id)?.slug);
    assert.ok(slug && slug !== 'undefined', 'the space needs a slug');

    return { id, slug, name };
  }
  async grant(node: string, who: { id: string }, role: 'viewer' | 'commenter' | 'editor' | 'manager') {
    this.ok(await this.setup(`/api/nodes/${node}/grants/user/${who.id}`, 'PUT', { role }, { cookie: this.admin.cookie }), `grant ${role}`);
  }
  async page(space: { slug: string }, title: string): Promise<string> {
    return String(this.ok(await this.setup('/api/pages', 'POST', { space: space.slug, parentPath: '', title, kind: 'doc' }, { cookie: this.admin.cookie }), `create page ${title}`).id);
  }
  async pat(owner: Person, scopes: string[]): Promise<string> {
    const body = this.ok(await this.setup('/api/me/tokens', 'POST', { name: `Activity gate ${unique()}`, scopes }, { cookie: owner.cookie }), 'create token');
    assert.equal(typeof body.token, 'string');

    return body.token;
  }
  async agent(owner: Person, maximum: string): Promise<string> {
    const body = this.ok(await this.setup('/api/agents', 'POST', { maximum, scopes: null }, { cookie: owner.cookie }), `create ${maximum} agent`);
    assert.equal(typeof body.token, 'string');

    return body.token;
  }

  // ---- the Activity API ---------------------------------------------------
  private queryString(q: Record<string, string | number | undefined>) {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(q)) if (value !== undefined) params.set(key, String(value));
    const text = params.toString();

    return text ? `?${text}` : '';
  }
  list(q: Record<string, string | number | undefined> = {}, auth: Auth = { cookie: this.admin.cookie }) {
    return this.http(`/api/admin/activity${this.queryString(q)}`, 'GET', undefined, auth);
  }
  csv(q: Record<string, string | number | undefined> = {}, auth: Auth = { cookie: this.admin.cookie }) {
    return this.http(`/api/admin/activity.csv${this.queryString(q)}`, 'GET', undefined, auth, { Accept: 'text/csv' });
  }
  /** Follows nextCursor to the end. Each page must hold at most `limit` rows. */
  async traverse(q: Record<string, string | number | undefined>, limit: number, between?: (page: number, items: ActivityItem[]) => Promise<void>): Promise<ActivityItem[]> {
    const all: ActivityItem[] = [];
    let cursor: string | undefined;

    for (let page = 1; page <= 2000; page++) {
      const wire = await this.list({ ...q, limit, ...(cursor ? { cursor } : {}) });
      assert.equal(wire.status, 200, `page ${page}: ${wire.text.slice(0, 300)}`);
      const body = wire.body as ActivityList;
      assert.ok(Array.isArray(body.items), `page ${page}: items must be an array`);
      assert.ok(body.items.length <= limit, `page ${page} holds ${body.items.length} rows, over the limit ${limit}`);
      all.push(...body.items);

      if (between) await between(page, body.items);

      if (body.nextCursor === null) return all;
      assert.equal(typeof body.nextCursor, 'string', 'nextCursor is a string or null');
      assert.ok(body.items.length > 0, `page ${page} offers a continuation without a row`);
      cursor = body.nextCursor;
    }

    assert.fail('the traversal did not end within 2000 pages');
  }
  /** The `activity.viewed` rows of one admin, once the fire-and-forget writes settled. */
  async settledViews(actorId: string, atLeast: number) {
    await until(async () => (await this.stack.viewEvents(actorId)).length >= atLeast, 10_000, `${atLeast} activity.viewed rows for the admin`);
  }
}

/** A CSV reader per RFC 4180: quoted cells may hold commas, quotes (doubled), CR and LF. Rows end at CRLF or LF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let i = 0;
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  while (i < body.length) {
    const ch = body[i]!;

    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') { cell += '"'; i += 2; continue; }

        quoted = false; i++; continue;
      }

      cell += ch; i++; continue;
    }

    if (ch === '"' && cell === '') { quoted = true; i++; continue; }

    if (ch === ',') { row.push(cell); cell = ''; i++; continue; }

    if (ch === '\r' || ch === '\n') {
      row.push(cell); cell = ''; rows.push(row); row = [];
      i += ch === '\r' && body[i + 1] === '\n' ? 2 : 1;
      continue;
    }

    cell += ch; i++;
  }

  assert.ok(!quoted, 'the CSV ends inside a quoted cell');

  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }

  return rows;
}

export const CSV_HEADER = ['id', 'at', 'actorId', 'actorName', 'actorEmail', 'action', 'target', 'meta'];

/** Cookie header text into Playwright cookies for the server origin. */
export function playwrightCookies(cookie: string) {
  return cookie.split('; ').filter(Boolean).map((pair) => {
    const eq = pair.indexOf('=');

    return { name: pair.slice(0, eq), value: pair.slice(eq + 1), url: BASE };
  });
}
