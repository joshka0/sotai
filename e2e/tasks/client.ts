// Black-box client of the tasks gate. It speaks the public HTTP API and the
// MCP endpoint, and reads the stack's own Postgres for three things: the stored
// text of a page (its front matter, the `.base` file), the rows of the
// `notifications` table, and the cleanup after a user removal. It imports no
// server module.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import * as yamlNS from 'js-yaml';
import { type Stack, BOOTSTRAP_EMAIL, SCIM_TOKEN } from './stack.ts';

const yaml = ((yamlNS as unknown as { default?: typeof yamlNS }).default ?? yamlNS) as typeof yamlNS;

export const PASSWORD = 'Tasks-gate-local-pw-4417!';

export interface Wire { status: number; body: any; text: string; headers: Headers }

export interface Auth { cookie?: string; token?: string }

export interface Person { id: string; email: string; name: string; username: string; cookie: string }

export const unique = () => randomUUID().slice(0, 8);

export const marker = (label: string) => `${label}-${randomUUID().slice(0, 8)}`;

/** A request that is itself under test never retries; setup requests honour the rate limiter. */
export class World {
  readonly pool: pg.Pool;
  admin!: Person;
  ui?: import('./ui.ts').UI;
  constructor(readonly stack: Stack) {
    this.pool = new pg.Pool({ connectionString: stack.databaseUrl(), max: 3, allowExitOnIdle: true });
  }
  async close() { await this.pool.end(); }
  get base() { return this.stack.base; }

  async http(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
    const headers: Record<string, string> = { Origin: this.base, Accept: 'application/json' };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(new URL(route, this.base), { method, headers, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
    const text = await response.text();
    let parsed: any = null;

    try { parsed = JSON.parse(text); } catch { /* not JSON */ }

    return { status: response.status, body: parsed, text, headers: response.headers };
  }
  /** Fixture setup only: waits out the rate limiter instead of failing. */
  async setup(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
    for (let attempt = 0; ; attempt++) {
      const wire = await this.http(route, method, body, auth);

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
    const state = this.ok(await this.setup('/api/auth/state', 'GET', undefined, { cookie }), 'auth state');

    return state.user as { id: string; name: string; email: string; username?: string };
  }

  async bootstrap(): Promise<Person> {
    const wire = await this.setup('/api/auth/sign-up/email', 'POST', { email: BOOTSTRAP_EMAIL, name: 'Dana Whitfield', password: PASSWORD });
    this.ok(wire, 'bootstrap admin sign-up');
    const cookie = this.cookieOf(wire);
    assert.ok(cookie, 'sign-up must set a cookie');
    const user = await this.userOf(cookie);
    this.admin = { id: user.id, email: user.email, name: user.name, username: user.username ?? 'dana', cookie };

    return this.admin;
  }
  /** A new active user by invitation. `name` is unique per user so a leak of it is detectable. */
  async person(label: string): Promise<Person> {
    const tag = unique();
    const email = `${label}-${tag}@example.com`;
    const name = `${label[0].toUpperCase()}${label.slice(1)} Ostrander ${tag}`;
    const username = `${label}${tag}`.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 30);
    const invite = this.ok(await this.setup('/api/invites', 'POST', { email, grants: [] }, { cookie: this.admin.cookie }), 'invite');
    const token = new URL(invite.url, this.base).pathname.split('/').at(-1)!;
    const wire = await this.setup(`/api/invite/${token}/accept`, 'POST', { email, name, password: PASSWORD, username });
    this.ok(wire, 'accept invite');
    const cookie = this.cookieOf(wire);
    assert.ok(cookie, 'accept must set a cookie');
    const user = await this.userOf(cookie);

    return { id: user.id, email, name, username, cookie };
  }
  async space(name = 'Roadmap'): Promise<{ id: string; slug: string }> {
    const body = this.ok(await this.setup('/api/spaces', 'POST', { name: `${name} ${unique()}` }, { cookie: this.admin.cookie }), 'create space');
    const id = String(body.id);
    const slug = String(body.slug ?? (await this.setup('/api/spaces', 'GET', undefined, { cookie: this.admin.cookie })).body?.spaces?.find((s: any) => s.id === id)?.slug);
    assert.ok(slug && slug !== 'undefined', 'the space needs a slug');

    return { id, slug };
  }
  async page(cookie: string, parent: string, title: string, markdown?: string): Promise<string> {
    const id = String(this.ok(await this.setup('/api/pages', 'POST', { parent, title }, { cookie }), `create page ${title}`).id);

    if (markdown !== undefined) this.ok(await this.setup(`/api/pages/${id}`, 'PUT', { markdown }, { cookie }), 'write page text');

    return id;
  }
  async grant(node: string, who: Person, role: 'viewer' | 'commenter' | 'editor' | 'manager') {
    this.ok(await this.setup(`/api/nodes/${node}/grants/user/${who.id}`, 'PUT', { role }, { cookie: this.admin.cookie }), `grant ${role}`);
  }
  async restrict(node: string) { this.ok(await this.setup(`/api/nodes/${node}/restriction`, 'PUT', undefined, { cookie: this.admin.cookie }), 'restrict page'); }
  async pat(owner: Person, scopes: string[]): Promise<string> {
    const body = this.ok(await this.setup('/api/me/tokens', 'POST', { name: `Tasks gate ${unique()}`, scopes }, { cookie: owner.cookie }), 'create token');
    assert.equal(typeof body.token, 'string');

    return body.token;
  }

  // ---- tasks --------------------------------------------------------------
  /** Declares property types for a space (`.sotai/properties.json`), as its admin. */
  async declare(space: { slug: string }, types: Record<string, string>) {
    this.ok(await this.setup(`/api/spaces/${space.slug}/property-types`, 'PUT', { types }, { cookie: this.admin.cookie }), 'declare property types');
  }
  /** A new active user with a member role on the space. */
  async member(space: { id: string }, label: string, role: 'viewer' | 'commenter' | 'editor' | 'manager'): Promise<Person> {
    const who = await this.person(label);
    await this.grant(space.id, who, role);

    return who;
  }
  /** A page in the space folder `Tasks/`, as `/task` creates it. */
  async task(space: { slug: string }, title: string, props: Record<string, unknown> = {}, cookie = this.admin.cookie): Promise<string> {
    const made = this.ok(await this.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Tasks', title, kind: 'doc' }, { cookie }), `create task ${title}`);

    if (Object.keys(props).length) this.ok(await this.setup(`/api/pages/${made.id}/properties`, 'PUT', { properties: props }, { cookie }), `set properties of ${title}`);

    return String(made.id);
  }
  props(page: string, auth: Auth) { return this.http(`/api/pages/${page}/properties`, 'GET', undefined, auth); }
  async propsOk(page: string, auth: Auth) { return this.ok(await this.props(page, auth), 'read properties'); }
  /** PUT of the whole property map, with the etag of a fresh GET unless one is given. */
  async setProps(page: string, properties: Record<string, unknown>, auth: Auth, etag?: string | null) {
    const tag = etag === undefined ? (await this.propsOk(page, auth)).etag : etag;

    return this.http(`/api/pages/${page}/properties`, 'PUT', { properties, etag: tag }, auth);
  }
  /** A base page with the given `.base` YAML. */
  async makeBase(space: { slug: string }, title: string, source: string, cookie = this.admin.cookie): Promise<string> {
    return String(this.ok(await this.setup('/api/pages', 'POST', { space: space.slug, title, kind: 'base', base: source }, { cookie }), 'create base').id);
  }
  query(base: string, auth: Auth, view?: string) { return this.http(`/api/pages/${base}/base${view ? `?view=${encodeURIComponent(view)}` : ''}`, 'GET', undefined, auth); }
  /** The board answer as columns: label -> titles of the cards in it, in column order. */
  async board(base: string, auth: Auth, view?: string): Promise<Array<{ label: string; count: number; titles: string[] }>> {
    const answer = this.ok(await this.query(base, auth, view), 'query base');
    assert.equal(answer.error, undefined, `the base answers without an error: ${JSON.stringify(answer.error)}`);

    return (answer.groups as any[]).map((g, i) => ({
      label: g.key === null ? '(no value)' : String(g.key.v),
      count: g.count,
      titles: (answer.rows as any[]).filter((r) => (r.groups ?? [r.group]).includes(i)).map((r) => r.title),
    }));
  }
  /** The stored text of a page (front matter and body; the whole file of a base). */
  async stored(page: string): Promise<string> {
    const { rows } = await this.pool.query('SELECT body FROM page_content WHERE page_id = $1', [page]);
    assert.equal(rows.length, 1, `page ${page} has one content row`);

    return String(rows[0].body);
  }
  /** The front matter of a page as stored, parsed; {} without one. */
  async frontMatter(page: string): Promise<Record<string, any>> {
    const match = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(await this.stored(page));

    return match ? ((yaml.load(match[1], { schema: yaml.CORE_SCHEMA }) as Record<string, any>) ?? {}) : {};
  }
  /** The `task_assigned` rows of the table, for a user and/or a page. */
  async taskRows(filter: { user?: string; page?: string } = {}) {
    const { rows } = await this.pool.query(
      `SELECT id, user_id, task_page_id, assigned_by, read_at FROM notifications WHERE kind = 'task_assigned' AND ($1::uuid IS NULL OR user_id = $1::uuid) AND ($2::text IS NULL OR task_page_id = $2) ORDER BY created_at, id`,
      [filter.user ?? null, filter.page ?? null]);

    return rows as Array<{ id: string; user_id: string; task_page_id: string; assigned_by: string | null; read_at: Date | null }>;
  }
  async notifications(who: Person) { return this.ok(await this.http('/api/notifications', 'GET', undefined, { cookie: who.cookie }), 'notifications'); }
  /** `task_assigned` items of the feed of a user, optionally for one page. */
  async taskFeed(who: Person, page?: string) {
    return ((await this.notifications(who)).items as any[]).filter((n) => n.kind === 'task_assigned' && (!page || n.task?.pageId === page));
  }
  /** One MCP tool call (stateless JSON-RPC over HTTP) with a personal access token. */
  async mcp(token: string, tool: string, args: Record<string, unknown>): Promise<{ isError: boolean; structured: any; text: string }> {
    const response = await fetch(new URL('/mcp', this.base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${token}`, Origin: this.base },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } }),
      signal: AbortSignal.timeout(30_000),
    });

    const raw = await response.text();
    assert.equal(response.status, 200, `MCP ${tool}: HTTP ${response.status} ${raw.slice(0, 300)}`);
    const data = raw.trimStart().startsWith('{') ? raw : raw.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
    const body = JSON.parse(data);
    assert.ok(body.result, `MCP ${tool}: no result in ${raw.slice(0, 300)}`);

    return { isError: Boolean(body.result.isError), structured: body.result.structuredContent, text: (body.result.content ?? []).map((c: any) => c.text ?? '').join('\n') };
  }
  /** Removal through the admin path (the settings page's call). */
  removeUser(target: Person) { return this.http(`/api/users/${target.id}`, 'DELETE', { confirmSelfRemoval: false }, { cookie: this.admin.cookie }); }
  async trash(page: string, auth: Auth) { return this.ok(await this.http(`/api/pages/${page}`, 'DELETE', undefined, auth), 'move to trash'); }
  async restoreFromTrash(page: string): Promise<string> {
    const items = this.ok(await this.http('/api/trash', 'GET', undefined, { cookie: this.admin.cookie }), 'list trash').items as { id: string; pageId: string }[];
    const item = items.find((i) => i.pageId === page);
    assert.ok(item, `the page ${page} must be in the trash`);

    return String(this.ok(await this.http(`/api/trash/${item.id}/restore`, 'POST', {}, { cookie: this.admin.cookie }), 'restore').pageId);
  }
}

export async function until(check: () => Promise<boolean>, ms: number, label: string) {
  const deadline = Date.now() + ms;

  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(100);
  }

  assert.fail(`${label} (waited ${ms} ms)`);
}

