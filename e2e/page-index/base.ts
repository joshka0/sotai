// Base of the gate's client: SQL on the stack's Postgres, HTTP, people, spaces and page operations of the
// public API. The index oracle, locks and cleanup are in `client.ts`.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { type Stack, BOOTSTRAP_EMAIL } from './stack.ts';
import { CheckpointError, NotImplemented } from './evidence.ts';
import { parseStored, type Hit } from './oracle.ts';

export const PASSWORD = 'PageIndex-gate-local-pw-4417!';

export interface Wire {
  status: number;
  body: any;
  text: string;
  headers: Headers;
  ms: number;
}

export interface Auth {
  cookie?: string;
  token?: string;
  base?: string;
}

export interface Person {
  id: string;
  email: string;
  name: string;
  username: string;
  cookie: string;
}

export interface PageRef {
  id: string;
  path: string;
  stem: string;
  space: string;
}

export const unique = () => randomUUID().slice(0, 8);

/** A lower-case alphanumeric token: one search word, no stemming surprises. */
export const token = (label = 'b') => `${label}${randomUUID().replaceAll('-', '').slice(0, 8)}`;

export async function until(check: () => Promise<boolean>, ms: number, label: string, every = 100) {
  const deadline = Date.now() + ms;

  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(every);
  }

  assert.fail(`${label} (waited ${ms} ms)`);
}

/** A checkpoint: polls fast and fails with CheckpointError, so the report tells "interleaving not reached" from "product wrong". */
export async function checkpoint<T>(label: string, probe: () => Promise<T | undefined | null | false>, ms: number, every = 25): Promise<T> {
  const deadline = Date.now() + ms;
  let last: unknown;

  while (Date.now() < deadline) {
    try {
      const value = await probe();

      if (value) return value;
    } catch (error) {
      if (error instanceof NotImplemented) throw error;
      last = error;
    }

    await delay(every);
  }

  throw new CheckpointError(`${label} (waited ${ms} ms${last ? `; last probe error: ${String(last).slice(0, 200)}` : ''})`);
}

export class WorldBase {
  readonly pool: pg.Pool;
  admin!: Person;
  notes: Array<{ label: string; value: unknown }> = [];
  /** `opts` points a second World at another database of the stack and the replica that serves it (the migration case). */
  constructor(
    readonly stack: Stack,
    readonly opts: { database?: string; base?: string } = {},
  ) {
    this.pool = new pg.Pool({ connectionString: stack.databaseUrl(opts.database), max: 6, allowExitOnIdle: true, application_name: 'pi-gate' });
    this.pool.on('error', () => {
      /* a paused or killed database ends idle clients */
    });
  }
  get base() {
    return this.opts.base ?? this.stack.base;
  }
  note(label: string, value: unknown) {
    this.notes.push({ label, value });
  }

  // ---- SQL ----------------------------------------------------------------
  /** A query on the gate pool. A missing column or table is the product lacking ADR 0025, not a harness fault. */
  async sql<T = any>(text: string, params: unknown[] = []): Promise<T[]> {
    try {
      return (await this.pool.query(text, params)).rows as T[];
    } catch (error: any) {
      if (error?.code === '42703' || error?.code === '42P01') throw new NotImplemented(String(error.message));
      throw error;
    }
  }
  async dbNow(): Promise<Date> {
    return (await this.sql<{ n: Date }>('SELECT clock_timestamp() AS n'))[0].n;
  }
  async content(id: string) {
    const rows = await this.sql<{ body: string; rev: string; updated_at: Date; deleted: boolean; path: string; space_slug: string }>(
      'SELECT body, rev, updated_at, deleted, path, space_slug FROM page_content WHERE page_id = $1',
      [id],
    );

    assert.equal(rows.length, 1, `page ${id} has one content row`);

    return { ...rows[0], rev: Number(rows[0].rev) };
  }
  /** The ADR 0025 columns of the content row. */
  async state(id: string) {
    const rows = await this.sql<{
      rev: string;
      indexed_rev: string;
      index_attempts: number;
      index_retry_at: Date;
      index_failed_rev: string | null;
      db_now: Date;
    }>('SELECT rev, indexed_rev, index_attempts, index_retry_at, index_failed_rev, clock_timestamp() AS db_now FROM page_content WHERE page_id = $1', [id]);

    assert.equal(rows.length, 1, `page ${id} has one content row`);
    const r = rows[0];

    return {
      rev: Number(r.rev),
      indexedRev: Number(r.indexed_rev),
      attempts: r.index_attempts,
      retryAt: r.index_retry_at,
      failedRev: r.index_failed_rev === null ? null : Number(r.index_failed_rev),
      now: r.db_now,
    };
  }
  /** "Clean": `indexed_rev = rev` and no link row resolved against an older space generation. */
  async isClean(id: string) {
    const rows = await this.sql<{ clean: boolean }>(
      `SELECT c.indexed_rev = c.rev AND NOT EXISTS (
         SELECT 1 FROM page_links l LEFT JOIN space_index_gen g ON g.space_slug = l.resolved_space
          WHERE l.source_page_id = c.page_id AND l.resolved_gen < COALESCE(g.gen, 0)) AS clean
         FROM page_content c WHERE c.page_id = $1`,
      [id],
    );

    return rows[0]?.clean === true;
  }

  // ---- HTTP ---------------------------------------------------------------
  async http(route: string, method = 'GET', body?: unknown, auth: Auth = {}, timeoutMs = 30_000): Promise<Wire> {
    const base = auth.base ?? this.base;
    const headers: Record<string, string> = { Origin: base, Accept: 'application/json' };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const begin = Date.now();

    const response = await fetch(new URL(route, base), {
      method,
      headers,
      redirect: 'manual',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const text = await response.text();
    let parsed: any = null;

    try {
      parsed = JSON.parse(text);
    } catch {
      /* not JSON */
    }

    return { status: response.status, body: parsed, text, headers: response.headers, ms: Date.now() - begin };
  }
  /** Fixture setup only: waits out the rate limiter instead of failing. */
  async setup(route: string, method = 'GET', body?: unknown, auth: Auth = { cookie: this.admin?.cookie }): Promise<Wire> {
    for (let attempt = 0; ; attempt++) {
      const wire = await this.http(route, method, body, auth);

      if (wire.status !== 429 || attempt === 4) return wire;
      await delay(Math.min(Math.max(Number(wire.headers.get('x-retry-after') ?? wire.headers.get('retry-after') ?? 10), 1), 70) * 1000);
    }
  }
  ok(wire: Wire, label: string) {
    assert.ok(wire.status >= 200 && wire.status < 300, `${label}: expected 2xx, got ${wire.status} ${wire.text.slice(0, 300)}`);

    return wire.body;
  }
  auth(base?: string): Auth {
    return { cookie: this.admin.cookie, base };
  }
  private cookieOf(wire: Wire) {
    return wire.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
  }
  async bootstrap(): Promise<Person> {
    const wire = await this.setup('/api/auth/sign-up/email', 'POST', { email: BOOTSTRAP_EMAIL, name: 'Dana Whitfield', password: PASSWORD }, {});
    this.ok(wire, 'bootstrap admin sign-up');
    const cookie = this.cookieOf(wire);
    assert.ok(cookie, 'sign-up must set a cookie');
    const state = this.ok(await this.setup('/api/auth/state', 'GET', undefined, { cookie }), 'auth state');
    this.admin = { id: state.user.id, email: state.user.email, name: state.user.name, username: state.user.username ?? 'dana', cookie };

    return this.admin;
  }
  async person(label: string): Promise<Person> {
    const tag = unique();
    const email = `${label}-${tag}@example.com`;
    const name = `${label[0].toUpperCase()}${label.slice(1)} Ostrander ${tag}`;

    const username = `${label}${tag}`
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 30);

    const invite = this.ok(await this.setup('/api/invites', 'POST', { email, grants: [] }), 'invite');
    const inviteToken = new URL(invite.url, this.base).pathname.split('/').at(-1)!;
    const wire = await this.setup(`/api/invite/${inviteToken}/accept`, 'POST', { email, name, password: PASSWORD, username }, {});
    this.ok(wire, 'accept invite');
    const cookie = this.cookieOf(wire);
    const state = this.ok(await this.setup('/api/auth/state', 'GET', undefined, { cookie }), 'auth state');

    return { id: state.user.id, email, name, username, cookie };
  }
  async space(name = 'Roadmap'): Promise<{ id: string; slug: string }> {
    const body = this.ok(await this.setup('/api/spaces', 'POST', { name: `${name} ${unique()}` }), 'create space');
    const id = String(body.id);
    const slug = String(body.slug ?? (await this.setup('/api/spaces')).body?.spaces?.find((s: any) => s.id === id)?.slug);
    assert.ok(slug && slug !== 'undefined', 'the space needs a slug');

    return { id, slug };
  }
  async grant(node: string, who: Person, role: 'viewer' | 'commenter' | 'editor' | 'manager') {
    this.ok(await this.setup(`/api/nodes/${node}/grants/user/${who.id}`, 'PUT', { role }), `grant ${role}`);
  }
  async restrict(node: string) {
    this.ok(await this.setup(`/api/nodes/${node}/restriction`, 'PUT'), 'restrict page');
  }
  async pat(owner: Person, scopes: string[] = ['read', 'write']): Promise<string> {
    const body = this.ok(await this.setup('/api/me/tokens', 'POST', { name: `Page index gate ${unique()}`, scopes }, { cookie: owner.cookie }), 'create token');

    return body.token as string;
  }

  // ---- pages --------------------------------------------------------------
  /** A page of any kind in the space; `markdown` is saved after creation (docs). */
  async create(space: { slug: string }, title: string, markdown?: string, extra: Record<string, unknown> = {}, parentPath = ''): Promise<PageRef> {
    const made = this.ok(await this.setup('/api/pages', 'POST', { space: space.slug, parentPath, title, ...extra }), `create page ${title}`);
    const ref = this.refOf(made, space.slug);

    if (markdown !== undefined) this.ok(await this.setup(`/api/pages/${ref.id}`, 'PUT', { markdown }), `write page ${title}`);

    return ref;
  }
  refOf(made: any, space: string): PageRef {
    const p = String(made.path);

    return {
      id: String(made.id),
      path: p,
      stem: p
        .split('/')
        .at(-1)!
        .replace(/\.[^.]+$/, ''),
      space,
    };
  }
  /** REST save. `pending` is the response's `indexPending`. */
  async save(id: string, markdown: string, auth: Auth = this.auth(), timeoutMs = 30_000) {
    const wire = await this.http(`/api/pages/${id}`, 'PUT', { markdown }, auth, timeoutMs);

    return { wire, ms: wire.ms, pending: wire.body?.indexPending === true };
  }
  async mcp(
    patToken: string,
    tool: string,
    args: Record<string, unknown>,
    timeoutMs = 30_000,
  ): Promise<{ isError: boolean; structured: any; text: string; ms: number }> {
    const begin = Date.now();

    const response = await fetch(new URL('/mcp', this.base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${patToken}`, Origin: this.base },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: tool, arguments: args } }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    const raw = await response.text();
    assert.equal(response.status, 200, `MCP ${tool}: HTTP ${response.status} ${raw.slice(0, 300)}`);

    const data = raw.trimStart().startsWith('{')
      ? raw
      : raw
          .split('\n')
          .filter((l) => l.startsWith('data:'))
          .map((l) => l.slice(5).trim())
          .join('');

    const body = JSON.parse(data);
    assert.ok(body.result, `MCP ${tool}: no result in ${raw.slice(0, 300)}`);

    return {
      isError: Boolean(body.result.isError),
      structured: body.result.structuredContent,
      text: (body.result.content ?? []).map((c: any) => c.text ?? '').join('\n'),
      ms: Date.now() - begin,
    };
  }
  doc(id: string, auth: Auth = this.auth()) {
    return this.http(`/api/pages/${id}`, 'GET', undefined, auth);
  }
  meta(id: string, auth: Auth = this.auth()) {
    return this.http(`/api/pages/${id}/meta`, 'GET', undefined, auth);
  }
  async tree(space: string, auth: Auth = this.auth()): Promise<any[]> {
    const flat: any[] = [];

    const walk = (nodes: any[]) => {
      for (const n of nodes ?? []) {
        flat.push(n);
        walk(n.children);
      }
    };

    walk(this.ok(await this.http(`/api/spaces/${space}/tree`, 'GET', undefined, auth), 'tree').tree);

    return flat;
  }
  async search(q: string, space?: string, auth: Auth = this.auth()): Promise<Hit[]> {
    const route = `/api/search?q=${encodeURIComponent(q)}${space ? `&space=${encodeURIComponent(space)}` : ''}&limit=50`;

    return this.ok(await this.http(route, 'GET', undefined, auth), 'sotai_search').hits as Hit[];
  }
  async backlinks(id: string, auth: Auth = this.auth()): Promise<string[]> {
    return (this.ok(await this.http(`/api/pages/${id}/backlinks`, 'GET', undefined, auth), 'backlinks').backlinks as any[]).map((b) => String(b.id));
  }
  async trash(id: string) {
    return this.ok(await this.http(`/api/pages/${id}`, 'DELETE', undefined, this.auth()), 'trash');
  }
  async restoreFromTrash(page: string): Promise<string> {
    const items = this.ok(await this.http('/api/trash', 'GET', undefined, this.auth()), 'list trash').items as { id: string; pageId: string }[];
    const item = items.find((i) => i.pageId === page);
    assert.ok(item, `the page ${page} must be in the trash`);

    return String(this.ok(await this.http(`/api/trash/${item.id}/restore`, 'POST', {}, this.auth()), 'restore').pageId);
  }
  /** Rename the file of a page (rewrites the links that name it). */
  rename(id: string, slug: string, timeoutMs = 120_000) {
    return this.http(`/api/pages/${id}/slug`, 'POST', { slug }, this.auth(), timeoutMs);
  }
  move(id: string, toParentPath: string, timeoutMs = 120_000) {
    return this.http(`/api/pages/${id}/move`, 'POST', { toParentPath }, this.auth(), timeoutMs);
  }
  setProps(id: string, properties: Record<string, unknown>, auth: Auth = this.auth(), timeoutMs = 30_000) {
    return this.http(`/api/pages/${id}/properties`, 'PUT', { properties }, auth, timeoutMs);
  }
  async frontMatter(id: string): Promise<Record<string, any>> {
    return parseStored((await this.content(id)).body).frontMatter as Record<string, any>;
  }
}
