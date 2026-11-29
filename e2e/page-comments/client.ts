// Black-box client of the comments gate. It speaks the public HTTP API, the
// y-websocket protocol of `/collab/:id`, and reads two things from the stack's
// own Postgres: whether a page's text row holds a marker (persistence) and
// whether comment rows exist (F22). It imports no server module.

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

export const PASSWORD = 'Comments-gate-local-pw-4417!';

export interface Wire { status: number; body: any; text: string; headers: Headers }

export interface Auth { cookie?: string; token?: string }

export interface Person { id: string; email: string; name: string; username: string; cookie: string }

export type Thread = { id: string; anchor: { start: any; end: any }; quote: string; resolvedAt: string | null; resolvedBy: any; comments: Comment[] };

/** A thread of the page as a whole (ADR 0021): it has neither an anchor nor a quote. */
export type PageThread = Omit<Thread, 'anchor' | 'quote'> & { anchor: null; quote: null };

export type Comment = { id: string; author: { id: string; name: string; username: string | null }; body: string; editedAt: string | null; deleted: boolean; canEdit: boolean; canDelete: boolean };

export const unique = () => randomUUID().slice(0, 8);

export const marker = (label: string) => `${label}-${randomUUID().slice(0, 8)}`;

/** A request that is itself under test never retries; setup requests honour the rate limiter. */
export class World {
  readonly pool: pg.Pool;
  private live = new Set<WebSocket>();
  admin!: Person;
  ui?: import('./ui.ts').UI;
  constructor(readonly stack: Stack) {
    this.pool = new pg.Pool({ connectionString: stack.databaseUrl(), max: 3, allowExitOnIdle: true });
  }
  async close() { this.closeSockets(); await this.pool.end(); }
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
  async space(name = 'Planning'): Promise<{ id: string; slug: string }> {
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
  /** A space with one page and one member per requested role. */
  async room(roles: Record<string, 'viewer' | 'commenter' | 'editor' | 'manager'>, markdown = 'Q3 budget review.\n\nFinance needs the revised travel numbers before Friday.\n') {
    const space = await this.space();
    const page = await this.page(this.admin.cookie, space.id, `Budget review ${unique()}`, markdown);
    const people: Record<string, Person> = {};

    for (const [label, role] of Object.entries(roles)) { people[label] = await this.person(label); await this.grant(space.id, people[label], role); }

    return { space, page, people };
  }
  async pat(owner: Person, scopes: string[]): Promise<string> {
    const body = this.ok(await this.setup('/api/me/tokens', 'POST', { name: `Comments gate ${unique()}`, scopes }, { cookie: owner.cookie }), 'create token');
    assert.equal(typeof body.token, 'string');

    return body.token;
  }

  // ---- comments -----------------------------------------------------------
  /** An anchor over the whole text of the page, written by Yjs itself, for cases that do not test anchors. */
  readonly wholeText = { start: { tname: 'content', assoc: 0 }, end: { tname: 'content', assoc: -1 } };
  list(page: string, auth: Auth) { return this.http(`/api/pages/${page}/comment-threads`, 'GET', undefined, auth); }
  async threads(page: string, auth: Auth): Promise<Thread[]> { return this.ok(await this.list(page, auth), 'list threads').threads; }
  create(page: string, auth: Auth, input: { body: string; quote?: string; anchor?: { start: any; end: any } }) {
    return this.http(`/api/pages/${page}/comment-threads`, 'POST', { anchor: input.anchor ?? this.wholeText, quote: input.quote ?? 'Finance needs the revised travel numbers', body: input.body }, auth);
  }
  async thread(page: string, auth: Auth, input: { body: string; quote?: string; anchor?: { start: any; end: any } }): Promise<Thread> {
    return this.ok(await this.create(page, auth, input), 'create thread').thread;
  }
  reply(page: string, thread: string, auth: Auth, body: string) { return this.http(`/api/pages/${page}/comment-threads/${thread}/comments`, 'POST', { body }, auth); }
  resolve(page: string, thread: string, auth: Auth, resolved: boolean) { return this.http(`/api/pages/${page}/comment-threads/${thread}`, 'PATCH', { resolved }, auth); }
  edit(page: string, thread: string, comment: string, auth: Auth, body: string) { return this.http(`/api/pages/${page}/comment-threads/${thread}/comments/${comment}`, 'PATCH', { body }, auth); }
  remove(page: string, thread: string, comment: string, auth: Auth) { return this.http(`/api/pages/${page}/comment-threads/${thread}/comments/${comment}`, 'DELETE', undefined, auth); }
  /** A request with exactly this JSON body, for the cases that test malformed thread input. */
  createRaw(page: string, auth: Auth, payload: unknown) { return this.http(`/api/pages/${page}/comment-threads`, 'POST', payload, auth); }
  /** A page-level thread: no anchor, no quote. */
  async pageThread(page: string, auth: Auth, body: string): Promise<PageThread> {
    const made = this.ok(await this.createRaw(page, auth, { body }), 'create page-level thread').thread;
    assert.equal(made.anchor, null, 'a page-level thread has no anchor');
    assert.equal(made.quote, null, 'a page-level thread has no quote');

    return made;
  }
  async revoke(node: string, type: 'user' | 'group', who: string) { this.ok(await this.setup(`/api/nodes/${node}/grants/${type}/${who}`, 'DELETE', undefined, { cookie: this.admin.cookie }), 'revoke grant'); }
  /** A bearer token of an agent whose ceiling is `maximum`, owned by `owner` (POST /api/agents; scopes read and write). */
  async agent(owner: Person, maximum: 'viewer' | 'commenter' | 'editor' | 'manager'): Promise<string> {
    const body = this.ok(await this.setup('/api/agents', 'POST', { maximum, scopes: null }, { cookie: owner.cookie }), `create ${maximum} agent`);
    assert.equal(typeof body.token, 'string', 'the agent answer holds the token');

    return body.token;
  }
  /** The stored columns of a thread row; the gate reads them only to see that target columns are all set or all null. */
  async threadRow(thread: string) {
    const { rows } = await this.pool.query('SELECT anchor_start, anchor_end, quote FROM page_comment_threads WHERE id = $1', [thread]);
    assert.equal(rows.length, 1, `thread row ${thread} exists`);

    return rows[0] as { anchor_start: unknown; anchor_end: unknown; quote: string | null };
  }
  async notifications(who: Person) { return this.ok(await this.http('/api/notifications', 'GET', undefined, { cookie: who.cookie }), 'notifications').items as any[]; }
  async commentNotes(who: Person, page?: string) {
    return (await this.notifications(who)).filter((n) => /^comment_/.test(n.kind) && (!page || n.comment?.pageId === page));
  }

  // ---- collab -------------------------------------------------------------
  closeSockets() { for (const s of this.live) s.terminate(); this.live.clear(); }
  async connect(pageId: string, who: Person): Promise<Live> {
    const url = new URL(`/collab/${encodeURIComponent(pageId)}`, this.base.replace('http:', 'ws:'));
    const socket = new WebSocket(url, { headers: { Cookie: who.cookie, Origin: this.base }, handshakeTimeout: 10_000 });
    this.live.add(socket);
    const live = new Live(socket);

    const status = await new Promise<number>((resolve, reject) => {
      socket.once('open', () => resolve(101));
      socket.once('unexpected-response', (_req, response) => { response.resume(); socket.terminate(); resolve(response.statusCode ?? 0); });
      socket.once('error', (err) => { if (!String(err.message).includes('closed before the connection was established')) reject(err); });
    });

    assert.equal(status, 101, `collab upgrade for ${who.name} must open (got ${status})`);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeSyncStep1(encoder, live.doc);
    socket.send(encoding.toUint8Array(encoder));
    await Promise.race([live.synced, delay(15_000).then(() => assert.fail('no sync from the collab server within 15 s'))]);

    return live;
  }
  /** True when the page's stored text row holds `needle`. */
  async stored(pageId: string, needle: string) {
    const { rows } = await this.pool.query('SELECT body FROM page_content WHERE page_id = $1', [pageId]);

    return rows.length === 1 && String(rows[0].body).includes(needle);
  }
  async storedAbsent(pageId: string, needle: string) {
    const { rows } = await this.pool.query('SELECT body FROM page_content WHERE page_id = $1', [pageId]);

    return rows.length === 1 && !String(rows[0].body).includes(needle);
  }
  /** Rows of a table whose JSON form contains `needle`; the gate does not need to know the column names. */
  async rowsWith(table: 'page_comments' | 'page_comment_threads', needle: string) {
    const { rows } = await this.pool.query(`SELECT count(*)::int AS n FROM ${table} t WHERE to_jsonb(t)::text LIKE $1`, [`%${needle}%`]);

    return rows[0].n as number;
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

// A minimal y-websocket client: sync step 1 on open, answers the server's sync
// messages, sends every local change as an update.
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
    this.doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === this || socket.readyState !== WebSocket.OPEN) return;
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, 0);
      syncProtocol.writeUpdate(encoder, update);
      socket.send(encoding.toUint8Array(encoder));
    });
  }
  get ytext() { return this.doc.getText('content'); }
  get text() { return this.ytext.toString(); }
  insert(index: number, text: string) { this.ytext.insert(index, text); }
  /** Anchor over `phrase`, as the editor writes it: two relative positions in JSON. */
  anchorOver(phrase: string) {
    const at = this.text.indexOf(phrase);
    assert.ok(at >= 0, `the text must contain "${phrase}"`);

    return {
      start: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(this.ytext, at)),
      end: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(this.ytext, at + phrase.length)),
    };
  }
  close() { this.socket.terminate(); }
}

/** Where a stored anchor points in a document: null when it does not resolve, else the range and the text in it. */
export function resolveAnchor(doc: Y.Doc, anchor: { start: any; end: any }) {
  const ytext = doc.getText('content');
  const start = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(anchor.start), doc);
  const end = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(anchor.end), doc);

  if (!start || !end || start.type !== ytext || end.type !== ytext) return null;

  return { start: start.index, end: end.index, text: end.index > start.index ? ytext.toString().slice(start.index, end.index) : '' };
}

export const SCIM = { token: SCIM_TOKEN };
