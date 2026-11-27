// Black-box client of the access matrix gate. It speaks the public HTTP API and
// the y-websocket protocol of `/collab/:id`. It imports no server module. The
// only database read is `auditRowCount`, which proves that a route wrote no
// application audit row for an admin read.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { type Stack, BOOTSTRAP_EMAIL, SCIM_TOKEN } from './stack.ts';

export const PASSWORD = 'Access-matrix-gate-pw-5521!';

export interface Wire { status: number; body: any; text: string; headers: Headers; bytes: Buffer }

export interface Auth { cookie?: string; token?: string }

export interface Person { id: string; email: string; name: string; username: string; cookie: string }

export type Role = 'viewer' | 'commenter' | 'editor' | 'manager';

export type Kind = 'doc' | 'board' | 'folder' | 'table' | 'form' | 'base';

export const unique = () => randomUUID().slice(0, 8);

export const marker = (label: string) => `${label}-${randomUUID().slice(0, 8)}`;

export const as = (p: { cookie: string }): Auth => ({ cookie: p.cookie });

/** A request that is itself under test never retries; setup requests honour the rate limiter. */
export class World {
  readonly pool: pg.Pool;
  private live = new Set<WebSocket>();
  admin!: Person;
  constructor(readonly stack: Stack) {
    this.pool = new pg.Pool({ connectionString: stack.databaseUrl(), max: 3, allowExitOnIdle: true });
  }
  async close() { this.closeSockets(); await this.pool.end(); }
  get base() { return this.stack.base; }

  async http(route: string, method = 'GET', body?: unknown, auth: Auth = {}, extra: Record<string, string> = {}): Promise<Wire> {
    const headers: Record<string, string> = { Origin: this.base, Accept: 'application/json', ...extra };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(new URL(route, this.base), { method, headers, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
    const bytes = Buffer.from(await response.arrayBuffer());
    const text = bytes.toString('utf8');
    let parsed: any = null;

    try { parsed = JSON.parse(text); } catch { /* not JSON */ }

    return { status: response.status, body: parsed, text, headers: response.headers, bytes };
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
  /** Multipart upload of one file. */
  async upload(route: string, filename: string, bytes: Buffer, auth: Auth, fields: Record<string, string> = {}): Promise<Wire> {
    const form = new FormData();

    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    form.append('file', new Blob([new Uint8Array(bytes)]), filename);
    const headers: Record<string, string> = { Origin: this.base };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
    const response = await fetch(new URL(route, this.base), { method: 'POST', headers, body: form, signal: AbortSignal.timeout(60_000) });
    const out = Buffer.from(await response.arrayBuffer());
    const text = out.toString('utf8');
    let parsed: any = null;

    try { parsed = JSON.parse(text); } catch { /* not JSON */ }

    return { status: response.status, body: parsed, text, headers: response.headers, bytes: out };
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
  /** A new active person who is an instance admin. */
  async otherAdmin(label = 'second'): Promise<Person> {
    const person = await this.person(label);
    this.ok(await this.setup(`/api/users/${person.id}`, 'PATCH', { isAdmin: true }, as(this.admin)), 'promote to instance admin');

    return person;
  }
  async signIn(person: Person): Promise<Person> {
    const wire = await this.setup('/api/auth/sign-in/email', 'POST', { email: person.email, password: PASSWORD });
    this.ok(wire, 'sign in');

    return { ...person, cookie: this.cookieOf(wire) };
  }
  async space(name = 'Planning'): Promise<{ id: string; slug: string; name: string }> {
    const full = `${name} ${unique()}`;
    const body = this.ok(await this.setup('/api/spaces', 'POST', { name: full }, { cookie: this.admin.cookie }), 'create space');
    const id = String(body.id ?? body.slug);
    const slug = String(body.slug ?? (await this.setup('/api/spaces', 'GET', undefined, { cookie: this.admin.cookie })).body?.spaces?.find((s: any) => s.id === id)?.slug);
    assert.ok(slug && slug !== 'undefined', 'the space needs a slug');

    return { id, slug, name: full };
  }
  async page(cookie: string, parent: string, title: string, markdown?: string, kind: Kind = 'doc'): Promise<string> {
    const id = String(this.ok(await this.setup('/api/pages', 'POST', { parent, title, kind }, { cookie }), `create ${kind} ${title}`).id);

    if (markdown !== undefined) this.ok(await this.setup(`/api/pages/${id}`, 'PUT', { markdown }, { cookie }), 'write page text');

    return id;
  }
  async grant(node: string, who: { id: string }, role: Role, type: 'user' | 'group' = 'user', as_: Auth = { cookie: this.admin.cookie }) {
    this.ok(await this.setup(`/api/nodes/${node}/grants/${type}/${who.id}`, 'PUT', { role }, as_), `grant ${role}`);
  }
  async revoke(node: string, who: { id: string }, type: 'user' | 'group' = 'user', as_: Auth = { cookie: this.admin.cookie }) {
    this.ok(await this.setup(`/api/nodes/${node}/grants/${type}/${who.id}`, 'DELETE', undefined, as_), 'revoke grant');
  }
  async restrict(node: string, as_: Auth) { this.ok(await this.setup(`/api/nodes/${node}/restriction`, 'PUT', undefined, as_), 'restrict'); }
  async pat(owner: Person, scopes: string[]): Promise<string> {
    const body = this.ok(await this.setup('/api/me/tokens', 'POST', { name: `Access matrix gate ${unique()}`, scopes }, { cookie: owner.cookie }), 'create token');
    assert.equal(typeof body.token, 'string');

    return body.token;
  }
  /** A bearer token of an agent whose ceiling is `maximum`, owned by `owner`. */
  async agent(owner: Person, maximum: Role): Promise<string> {
    const body = this.ok(await this.setup('/api/agents', 'POST', { maximum, scopes: null }, { cookie: owner.cookie }), `create ${maximum} agent`);
    assert.equal(typeof body.token, 'string', 'the agent answer holds the token');

    return body.token;
  }
  /** Application audit rows of admin reads that target `space` (the node id of a space). */
  async auditRowCount(space: string) {
    const { rows } = await this.pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action = 'access.admin_read' AND target = $1", [space]);

    return rows[0].n as number;
  }

  // ---- collab -------------------------------------------------------------
  closeSockets() { for (const s of this.live) s.terminate(); this.live.clear(); }
  /** Status of the WebSocket upgrade, and the live session when it opened. */
  async tryConnect(pageId: string, who: Person): Promise<{ status: number; live?: Live }> {
    const url = new URL(`/collab/${encodeURIComponent(pageId)}`, this.base.replace('http:', 'ws:'));
    const socket = new WebSocket(url, { headers: { Cookie: who.cookie, Origin: this.base }, handshakeTimeout: 10_000 });
    this.live.add(socket);
    const live = new Live(socket);

    const status = await new Promise<number>((resolve, reject) => {
      socket.once('open', () => resolve(101));
      socket.once('unexpected-response', (_req, response) => { response.resume(); socket.terminate(); resolve(response.statusCode ?? 0); });
      socket.once('error', (err) => { if (!String(err.message).includes('closed before the connection was established')) reject(err); });
    });

    if (status !== 101) return { status };
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeSyncStep1(encoder, live.doc);
    socket.send(encoding.toUint8Array(encoder));
    await Promise.race([live.synced, delay(15_000).then(() => assert.fail('no sync from the collab server within 15 s'))]);

    return { status, live };
  }
  async connect(pageId: string, who: Person): Promise<Live> {
    const { status, live } = await this.tryConnect(pageId, who);
    assert.equal(status, 101, `collab upgrade for ${who.name} must open (got ${status})`);

    return live!;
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

// A minimal y-websocket client: sync step 1 on open, answers the server's sync messages.
export class Live {
  readonly doc = new Y.Doc();
  readonly synced: Promise<void>;
  private markSynced!: () => void;
  constructor(readonly socket: WebSocket) {
    this.synced = new Promise((resolve) => { this.markSynced = resolve; });
    socket.binaryType = 'arraybuffer';
    socket.on('message', (data: ArrayBuffer) => {
      const decoder = decoding.createDecoder(new Uint8Array(data));

      if (decoding.readVarUint(decoder) !== 0) return;
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      const type = syncProtocol.readSyncMessage(decoder, encoder, this.doc, this);

      if (type === syncProtocol.messageYjsSyncStep2) this.markSynced();

      if (encoding.length(encoder) > 1 && socket.readyState === WebSocket.OPEN) socket.send(encoding.toUint8Array(encoder));
    });
  }
  get text() { return this.doc.getText('content').toString(); }
  close() { this.socket.terminate(); }
}

export const SCIM = { token: SCIM_TOKEN };
