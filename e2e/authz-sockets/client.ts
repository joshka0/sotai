// HTTP and WebSocket client of the live-session gate. It speaks only the
// public API (`e2e/authz-http/CONTRACT.md`) and the y-websocket protocol.
// It imports no server module. The one exception to "black box": the
// gate reads the page's `page_content` row in the stack's own Postgres to
// prove that a write was or was not persisted (ADR 0007: the row is the
// page; there is no page file).

import assert from 'node:assert/strict';
import { captureSessionOwner, cookieWriteHeaders, sessionDeclaration } from '../principal-fixture.ts';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';

export const base = process.env.AUTHZ_LIVE_GATE_BASE ?? 'http://127.0.0.1:4990';

const ROOT = path.resolve(import.meta.dirname, '../..');

export const BOOTSTRAP_EMAIL = 'bootstrap@example.com';

export const PASSWORD = 'Live-gate-local-password-581!';

// The server's write debounce, read from the source so the gate follows a change.
export const WRITE_DEBOUNCE_MS = (() => {
  const source = fs.readFileSync(path.join(ROOT, 'server/collab.ts'), 'utf8');
  const match = /const WRITE_DEBOUNCE_MS = (\d+);/.exec(source);
  assert.ok(match, 'server/collab.ts must declare WRITE_DEBOUNCE_MS');

  return Number(match[1]);
})();

// A refused write must stay absent at least this long after it was sent.
export const NEGATIVE_WAIT_MS = 2 * WRITE_DEBOUNCE_MS + 500;

export const CLOSE_MS = 3500;

export interface Wire {
  status: number;
  body: any;
  text: string;
}

export interface Auth {
  cookie?: string;
  token?: string;
}

export interface Person {
  id: string;
  email: string;
  cookie: string;
}

export async function http(route: string, method = 'GET', body?: unknown, auth: Auth = {}): Promise<Wire> {
  const headers: Record<string, string> = { Origin: base, Accept: 'application/json' };

  if (auth.cookie) headers.Cookie = auth.cookie;

  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  Object.assign(headers, cookieWriteHeaders(auth.cookie ?? '', method, Boolean(auth.token)));

  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const r = await fetch(new URL(route, base), {
    method,
    headers,
    redirect: 'manual',
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });

  const text = await r.text();
  let parsed: any = null;

  try {
    parsed = JSON.parse(text);
  } catch {
    /* not JSON */
  }

  return { status: r.status, body: parsed, text: text.slice(0, 300), cookies: r.headers.getSetCookie() } as Wire & { cookies: string[] };
}

export function ok(r: Wire, label: string) {
  assert.ok(r.status >= 200 && r.status < 300, `${label}: expected 2xx, got ${r.status} ${r.text}`);

  return r.body;
}

function cookieOf(r: Wire & { cookies?: string[] }) {
  return (r.cookies ?? []).map((c) => c.split(';')[0]).join('; ');
}

const unique = () => randomUUID().slice(0, 8);

async function sessionUser(cookie: string): Promise<string> {
  const r = await http('/api/auth/get-session', 'GET', undefined, { cookie });
  const id = r.body?.user?.id;
  assert.equal(typeof id, 'string', 'session must name its user');
  captureSessionOwner(cookie, id);

  return id;
}

// The bootstrap admin. The first call signs up; later calls sign in.
export async function admin(): Promise<Person> {
  let r = (await http('/api/auth/sign-up/email', 'POST', { email: BOOTSTRAP_EMAIL, password: PASSWORD, name: 'Gate Admin' })) as Wire & { cookies: string[] };

  if (r.status >= 300) r = (await http('/api/auth/sign-in/email', 'POST', { email: BOOTSTRAP_EMAIL, password: PASSWORD })) as Wire & { cookies: string[] };
  ok(r, 'bootstrap admin sign-up or sign-in');
  const cookie = cookieOf(r);
  assert.ok(cookie, 'admin sign-in must set a cookie');

  return { id: await sessionUser(cookie), email: BOOTSTRAP_EMAIL, cookie };
}

// A new active user through an admin invitation (rule 82).
export async function person(adminCookie: string, label: string): Promise<Person> {
  const email = `${label}-${unique()}@example.com`;
  const invite = ok(await http('/api/invites', 'POST', { email, grants: [] }, { cookie: adminCookie }), 'create invitation');
  const token = new URL(invite.url, base).pathname.split('/').at(-1)!;
  const r = (await http(`/api/invite/${token}/accept`, 'POST', { email, password: PASSWORD, name: label })) as Wire & { cookies: string[] };
  ok(r, 'accept invitation');
  const cookie = cookieOf(r);
  assert.ok(cookie, 'invitation acceptance must set a cookie');

  return { id: await sessionUser(cookie), email, cookie };
}

export async function space(cookie: string, name = 'Live gate'): Promise<string> {
  const body = ok(await http('/api/spaces', 'POST', { name: `${name} ${unique()}` }, { cookie }), 'create space');
  assert.equal(typeof body?.id, 'string', 'space create must answer an id');

  return body.id;
}

export async function folder(cookie: string, parent: string, name: string): Promise<string> {
  const body = ok(await http('/api/folders', 'POST', { parent, name }, { cookie }), `create folder ${name}`);

  return body.id;
}

export async function page(cookie: string, parent: string, title: string): Promise<string> {
  const body = ok(await http('/api/pages', 'POST', { parent, title }, { cookie }), `create page ${title}`);

  return body.id;
}

export async function grant(cookie: string, node: string, subject: string, role: string) {
  ok(await http(`/api/nodes/${node}/grants/${subject}`, 'PUT', { role }, { cookie }), `grant ${role} to ${subject}`);
}

export async function revoke(cookie: string, node: string, subject: string) {
  ok(await http(`/api/nodes/${node}/grants/${subject}`, 'DELETE', undefined, { cookie }), `revoke ${subject}`);
}

export async function restrict(cookie: string, node: string) {
  ok(await http(`/api/nodes/${node}/restriction`, 'PUT', undefined, { cookie }), 'restrict');
}

export async function createLink(auth: Auth, node: string, body: object = {}) {
  return http(`/api/nodes/${node}/share-links`, 'POST', body, auth);
}

export async function link(cookie: string, node: string, expiresAt?: Date): Promise<{ id: string; token: string }> {
  const body = ok(await createLink({ cookie }, node, expiresAt ? { expiresAt: expiresAt.toISOString() } : {}), 'create share link');
  assert.equal(typeof body?.token, 'string', 'share link create must answer a token');

  return { id: body.id, token: body.token };
}

export async function agent(cookie: string, maximum: string, scopes: string[] | null = null): Promise<{ id: string; token: string }> {
  const body = ok(await http('/api/agents', 'POST', { maximum, scopes }, { cookie }), `create agent (${maximum})`);
  assert.equal(typeof body?.token, 'string', 'agent create must answer a token');

  return { id: body.id, token: body.token };
}

export async function disable(adminCookie: string, user: string) {
  ok(await http(`/api/users/${user}`, 'PATCH', { disabled: true }, { cookie: adminCookie }), 'disable user');
}

export async function readMarkdown(cookie: string, pageId: string): Promise<string> {
  const body = ok(await http(`/api/pages/${pageId}`, 'GET', undefined, { cookie }), 'manager reads the page');

  return String(body?.markdown ?? '');
}

let db: pg.Pool | undefined;

async function rowContains(pageId: string, marker: string): Promise<boolean> {
  const url = process.env.AUTHZ_LIVE_GATE_DATABASE_URL;
  assert.ok(url, 'AUTHZ_LIVE_GATE_DATABASE_URL must name the stack database');
  db ??= new pg.Pool({ connectionString: url, max: 2, allowExitOnIdle: true });
  const { rows } = await db.query('SELECT body FROM page_content WHERE page_id = $1', [pageId]);

  return rows.length === 1 && String(rows[0].body).includes(marker);
}

export interface Persistence {
  row: boolean;
  read: boolean;
}

export async function persistence(managerCookie: string, pageId: string, marker: string): Promise<Persistence> {
  return { row: await rowContains(pageId, marker), read: (await readMarkdown(managerCookie, pageId)).includes(marker) };
}

export async function until(check: () => Promise<boolean>, ms: number, label: string) {
  const deadline = Date.now() + ms;

  while (Date.now() < deadline) {
    if (await check()) return;
    await delay(100);
  }

  assert.fail(`${label} (waited ${ms} ms)`);
}

export const marker = (label: string) => `gate-${label}-${randomUUID()}`;

// ---------------------------------------------------------------------------
// Sockets
// ---------------------------------------------------------------------------

const open = new Set<WebSocket>();

export function closeAll() {
  for (const s of open) s.terminate();
  open.clear();
}

function socketUrl(pageId: string, share?: string) {
  const url = new URL(`/collab/${encodeURIComponent(pageId)}`, base.replace('http:', 'ws:'));

  if (share) url.searchParams.set('share', share);

  return url;
}

// A minimal y-websocket client: sync step 1 on open, answers the server's
// sync messages, sends every local change as an update.
export class Live {
  readonly doc = new Y.Doc();
  status = 0;
  closeCode: number | undefined;
  readonly synced: Promise<void>;
  readonly closed: Promise<number>;
  private markSynced!: () => void;
  constructor(readonly socket: WebSocket) {
    this.synced = new Promise((resolve) => {
      this.markSynced = resolve;
    });
    this.closed = new Promise((resolve) =>
      socket.once('close', (code) => {
        this.closeCode = code;
        resolve(code);
      }),
    );
    socket.binaryType = 'arraybuffer';
    socket.on('message', (data: ArrayBuffer) => {
      const decoder = decoding.createDecoder(new Uint8Array(data));

      if (decoding.readVarUint(decoder) !== 0) return; // awareness and others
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
  get text() {
    return this.doc.getText('content').toString();
  }
  write(text: string) {
    const t = this.doc.getText('content');
    t.insert(t.length, `\n\n${text}\n`);
  }
  get isOpen() {
    return this.socket.readyState === WebSocket.OPEN;
  }
  // True when the server closed the socket within `ms`.
  async closesWithin(ms = CLOSE_MS) {
    return Promise.race([this.closed.then(() => true), delay(ms).then(() => false)]);
  }
}

// Opens a collab socket. Answers the HTTP status of the upgrade (101 when open).
export async function connect(pageId: string, opts: { cookie?: string; share?: string } = {}): Promise<Live> {
  const url = socketUrl(pageId, opts.share);
  url.searchParams.set('expectedPrincipal', sessionDeclaration(opts.cookie ?? '') ?? 'anonymous');
  const socket = new WebSocket(url, { headers: opts.cookie ? { Cookie: opts.cookie, Origin: base } : { Origin: base }, handshakeTimeout: 10_000 });
  open.add(socket);
  const live = new Live(socket);
  live.status = await new Promise<number>((resolve, reject) => {
    socket.once('open', () => resolve(101));
    socket.once('unexpected-response', (_req, response) => {
      response.resume();
      socket.terminate();
      resolve(response.statusCode ?? 0);
    });
    socket.once('error', (err) => {
      if (!String(err.message).includes('closed before the connection was established')) reject(err);
    });
  });

  if (live.status === 101) {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, 0);
    syncProtocol.writeSyncStep1(encoder, live.doc);
    socket.send(encoding.toUint8Array(encoder));
  }

  return live;
}

// Opens a socket and waits for the first sync. Fails when the upgrade is refused.
export async function joined(pageId: string, opts: { cookie?: string; share?: string } = {}, label = 'socket'): Promise<Live> {
  const live = await connect(pageId, opts);
  assert.equal(live.status, 101, `${label}: the upgrade must open (got ${live.status})`);
  await Promise.race([live.synced, delay(10_000).then(() => assert.fail(`${label}: no sync from the server within 10 s`))]);

  return live;
}

export async function refusedUpgrade(pageId: string, opts: { cookie?: string; share?: string }, label: string) {
  const live = await connect(pageId, opts);
  assert.notEqual(live.status, 101, `${label}: the upgrade must be refused`);
  assert.ok(live.status >= 400 && live.status < 500, `${label}: expected a 4xx refusal, got ${live.status}`);
}

// The refused write must not persist; an editor's later write must persist.
// The control write is sent after the refused write, so once it is in the
// row, a persisted refused write would be in the row too.
export async function writeNotPersisted(opts: { pageId: string; managerCookie: string; refused: Live; control: Live; label: string }) {
  const bad = marker(`${opts.label}-refused`);
  const sentAt = Date.now();
  opts.refused.write(bad);
  await delay(300);
  const good = marker(`${opts.label}-control`);
  opts.control.write(good);
  await until(
    async () => {
      const p = await persistence(opts.managerCookie, opts.pageId, good);

      return p.row && p.read;
    },
    20_000,
    `${opts.label}: positive control: the editor's write must be persisted`,
  );
  const left = sentAt + NEGATIVE_WAIT_MS - Date.now();

  if (left > 0) await delay(left);
  const p = await persistence(opts.managerCookie, opts.pageId, bad);
  assert.equal(p.row, false, `${opts.label}: the refused write reached the page's content row`);
  assert.equal(p.read, false, `${opts.label}: the refused write is in the page a manager reads`);
}

export async function writePersisted(opts: { pageId: string; managerCookie: string; writer: Live; label: string }) {
  const good = marker(`${opts.label}-accepted`);
  opts.writer.write(good);
  await until(
    async () => {
      const p = await persistence(opts.managerCookie, opts.pageId, good);

      return p.row && p.read;
    },
    20_000,
    `${opts.label}: the accepted write must be persisted`,
  );
}
