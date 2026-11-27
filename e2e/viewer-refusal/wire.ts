// Wire helpers of the server cases. Frame bytes are written from ADR 0034, with
// lib0 only; this file imports no product module. People, spaces and grants come
// from the public HTTP client of the live-session gate.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { captureSessionOwner, sessionDeclaration } from '../principal-fixture.ts';
import * as c from '../authz-sockets/client.ts';

export { c };

export const base = c.base;

export const CONTROL = 4;

export const OP_REQUEST = 0,
  OP_ACCEPTED = 1,
  OP_REFUSED = 2;

export const READ_ONLY = 0;

// --- Frame encoding (independent of the product) --------------------------

export function varUints(...values: number[]): Uint8Array {
  const e = encoding.createEncoder();

  for (const v of values) encoding.writeVarUint(e, v);

  return encoding.toUint8Array(e);
}

/** Client to server: `varUint(4), varUint(0), varUint(id)`. */
export const checkpointRequest = (id: number) => varUints(CONTROL, OP_REQUEST, id);

/** Server to client: `varUint(4), varUint(1), varUint(id), varUint8Array(stateVector)`. */
export function checkpointAccepted(id: number, vector: Uint8Array): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, CONTROL);
  encoding.writeVarUint(e, OP_ACCEPTED);
  encoding.writeVarUint(e, id);
  encoding.writeVarUint8Array(e, vector);

  return encoding.toUint8Array(e);
}

/** Server to client: `varUint(4), varUint(2), varUint(id), varUint(0)`. */
export const refusal = (id: number, reason = READ_ONLY) => varUints(CONTROL, OP_REFUSED, id, reason);

export const emptyVector = () => Y.encodeStateVector(new Y.Doc());

export function stepOne(doc: Y.Doc): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 0);
  syncProtocol.writeSyncStep1(e, doc);

  return encoding.toUint8Array(e);
}

/** A real sync step 2 carrying everything `doc` holds. */
export function stepTwo(doc: Y.Doc): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 0);
  syncProtocol.writeSyncStep2(e, doc);

  return encoding.toUint8Array(e);
}

/** A real sync update frame. */
export function updateFrame(update: Uint8Array): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 0);
  syncProtocol.writeUpdate(e, update);

  return encoding.toUint8Array(e);
}

export function awarenessFrame(awareness: awarenessProtocol.Awareness): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, 1);
  encoding.writeVarUint8Array(e, awarenessProtocol.encodeAwarenessUpdate(awareness, [awareness.clientID]));

  return encoding.toUint8Array(e);
}

export type Parsed =
  | { kind: 'control'; op: number; id: number; reason?: number; vector?: Uint8Array; rest: number }
  | { kind: 'sync'; sub: number }
  | { kind: 'awareness' }
  | { kind: 'other'; top: number }
  | { kind: 'malformed' };

export function parse(bytes: Uint8Array): Parsed {
  try {
    const d = decoding.createDecoder(bytes);
    const top = decoding.readVarUint(d);

    if (top === 0) return { kind: 'sync', sub: decoding.readVarUint(d) };

    if (top === 1) return { kind: 'awareness' };

    if (top !== CONTROL) return { kind: 'other', top };
    const op = decoding.readVarUint(d);
    const id = decoding.readVarUint(d);

    if (op === OP_ACCEPTED) {
      const vector = decoding.readVarUint8Array(d);

      return { kind: 'control', op, id, vector, rest: decoding.hasContent(d) ? 1 : 0 };
    }

    if (op === OP_REFUSED) {
      const reason = decoding.readVarUint(d);

      return { kind: 'control', op, id, reason, rest: decoding.hasContent(d) ? 1 : 0 };
    }

    return { kind: 'control', op, id, rest: decoding.hasContent(d) ? 1 : 0 };
  } catch {
    return { kind: 'malformed' };
  }
}

export const hex = (b: Uint8Array) => [...b].join(',');

// --- A recording client -----------------------------------------------------

const sockets = new Set<WebSocket>();

export function closeAllRaw() {
  for (const s of sockets) s.terminate();
  sockets.clear();
}

export interface Frame {
  at: number;
  bytes: Uint8Array;
  parsed: Parsed;
}

export interface Dial {
  cookie?: string;
  share?: string;
  principal?: string;
}

/**
 * A client that records every frame and sends only what a case tells it to.
 * It answers nothing by itself: a reply would be an update the case did not choose.
 */
export class Wire {
  readonly frames: Frame[] = [];
  readonly doc = new Y.Doc();
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  status = 0;
  closeCode: number | undefined;
  closeReason = '';
  closed = false;
  private constructor(readonly socket: WebSocket) {}

  static async dial(pageId: string, opts: Dial = {}): Promise<Wire> {
    const url = new URL(`/collab/${encodeURIComponent(pageId)}`, base.replace('http:', 'ws:'));

    if (opts.share) url.searchParams.set('share', opts.share);
    url.searchParams.set('expectedPrincipal', opts.principal ?? sessionDeclaration(opts.cookie ?? '') ?? 'anonymous');
    const socket = new WebSocket(url, { headers: opts.cookie ? { Cookie: opts.cookie, Origin: base } : { Origin: base }, handshakeTimeout: 10_000 });
    sockets.add(socket);
    socket.binaryType = 'nodebuffer';
    const wire = new Wire(socket);
    socket.on('message', (data: Buffer) => {
      const bytes = new Uint8Array(data);
      wire.frames.push({ at: Date.now(), bytes, parsed: parse(bytes) });
    });
    socket.on('close', (code, reason) => {
      wire.closed = true;
      wire.closeCode = code;
      wire.closeReason = reason.toString();
    });
    wire.status = await new Promise<number>((resolve, reject) => {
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

    return wire;
  }
  /** Dials, requires an open socket, and sends sync step 1 like a client that starts to sync. */
  static async open(pageId: string, opts: Dial = {}, label = 'socket'): Promise<Wire> {
    const wire = await Wire.dial(pageId, opts);
    assert.equal(wire.status, 101, `${label}: the upgrade must open (got ${wire.status})`);

    return wire;
  }
  /** Opens, sends step 1 and applies the server's step 2 to `doc` without replying to anything. */
  static async synced(pageId: string, opts: Dial = {}, label = 'socket'): Promise<Wire> {
    const wire = await Wire.open(pageId, opts, label);
    wire.send(stepOne(wire.doc));
    await wire.until(() => wire.frames.some((f) => f.parsed.kind === 'sync' && f.parsed.sub === 1), 10_000, `${label}: no sync step 2 within 10 s`);
    wire.applyServerState();

    return wire;
  }
  /** Applies every received sync step 2 or update frame to this client's doc. */
  applyServerState() {
    for (const f of this.frames) {
      if (f.parsed.kind !== 'sync' || f.parsed.sub === 0) continue;
      const d = decoding.createDecoder(f.bytes);
      decoding.readVarUint(d);
      decoding.readVarUint(d);
      Y.applyUpdate(this.doc, decoding.readVarUint8Array(d), 'server');
    }

    for (const f of this.frames) {
      if (f.parsed.kind !== 'awareness') continue;
      const d = decoding.createDecoder(f.bytes);
      decoding.readVarUint(d);

      try {
        awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(d), 'server');
      } catch {
        /* not for this case */
      }
    }
  }
  get text() {
    return this.doc.getText('content').toString();
  }
  /** Sends when the socket is open; a server may close it after a bad frame, which is not a test error. */
  send(bytes: Uint8Array) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(bytes);
  }
  get open() {
    return this.socket.readyState === WebSocket.OPEN;
  }
  /** Edits the local doc and returns the real Yjs update that edit produced. */
  edit(change: (text: Y.Text) => void): Uint8Array {
    let captured: Uint8Array | undefined;

    const on = (u: Uint8Array) => {
      captured = u;
    };

    this.doc.once('update', on);
    change(this.doc.getText('content'));
    assert.ok(captured, 'the edit must produce a Yjs update');

    return captured;
  }
  control(from = 0): Array<Frame & { parsed: Extract<Parsed, { kind: 'control' }> }> {
    return this.frames.slice(from).filter((f): f is Frame & { parsed: Extract<Parsed, { kind: 'control' }> } => f.parsed.kind === 'control');
  }
  refusals(from = 0) {
    return this.control(from).filter((f) => f.parsed.op === OP_REFUSED);
  }
  accepted(from = 0) {
    return this.control(from).filter((f) => f.parsed.op === OP_ACCEPTED);
  }
  async until(check: () => boolean, ms: number, label: string) {
    const deadline = Date.now() + ms;

    while (Date.now() < deadline) {
      if (check()) return;
      await delay(50);
    }

    assert.fail(`${label} (waited ${ms} ms)`);
  }
  /** Waits for a control frame, from frame index `from`, that matches. */
  async waitControl(match: (p: Extract<Parsed, { kind: 'control' }>) => boolean, from: number, ms: number, label: string) {
    await this.until(() => this.control(from).some((f) => match(f.parsed)), ms, label);

    return this.control(from).find((f) => match(f.parsed))!;
  }
  /** Sends a checkpoint request and returns the first control reply to it (or undefined after `ms`). */
  async checkpoint(id: number, ms = 5_000) {
    const from = this.frames.length;
    this.send(checkpointRequest(id));

    try {
      return await this.waitControl((p) => p.id === id && p.op !== OP_REQUEST, from, ms, `checkpoint ${id}`);
    } catch {
      return undefined;
    }
  }
}

// --- Page and database helpers ----------------------------------------------

// The title is the first heading: a body without one makes the editor add one, which is a local edit even for a viewer.
export const TEXT = '# Budget review\n\nQuarterly budget review.\n\nFinance needs the revised travel numbers before Friday.\n';

/** Sign in first: a failed sign-up on every call would trip the server's attempt limit. */
let adminOnce: Promise<c.Person> | undefined;

export function adminUser(): Promise<c.Person> {
  adminOnce ??= (async () => {
    const credentials = { email: c.BOOTSTRAP_EMAIL, password: c.PASSWORD };
    let r = (await c.http('/api/auth/sign-in/email', 'POST', credentials)) as c.Wire & { cookies: string[] };

    if (r.status >= 300) r = (await c.http('/api/auth/sign-up/email', 'POST', { ...credentials, name: 'Gate Admin' })) as c.Wire & { cookies: string[] };
    c.ok(r, 'bootstrap admin sign-in or sign-up');
    const cookie = r.cookies.map((raw) => raw.split(';')[0]).join('; ');
    const session = await c.http('/api/auth/get-session', 'GET', undefined, { cookie });
    const id = session.body?.user?.id;
    assert.equal(typeof id, 'string', 'the session must name its user');
    captureSessionOwner(cookie, id);

    return { id, email: c.BOOTSTRAP_EMAIL, cookie };
  })();

  return adminOnce;
}

export async function world() {
  const admin = await adminUser();
  const spaceId = await c.space(admin.cookie, 'Refusal gate');
  const pageId = await c.page(admin.cookie, spaceId, 'Budget review');
  c.ok(await c.http(`/api/pages/${pageId}`, 'PUT', { markdown: TEXT }, { cookie: admin.cookie }), 'write page text');

  return { admin, spaceId, pageId };
}

export async function member(admin: c.Person, spaceId: string, role: string | undefined, label: string) {
  const p = await c.person(admin.cookie, label);

  if (role) await c.grant(admin.cookie, spaceId, `user/${p.id}`, role);

  return p;
}

export const serverText = (admin: c.Person, pageId: string) => c.readMarkdown(admin.cookie, pageId);

/**
 * The refused change must not persist. An editor's later change is the positive
 * control: once it is in the row, a persisted refused change would be there too.
 */
export async function neverPersisted(opts: { admin: c.Person; pageId: string; refusedMarker: string; control: Wire; label: string }) {
  const good = c.marker(`${opts.label}-control`);
  opts.control.send(updateFrame(opts.control.edit((t) => t.insert(t.length, `\n\n${good}\n`))));
  await c.until(
    async () => {
      const p = await c.persistence(opts.admin.cookie, opts.pageId, good);

      return p.row && p.read;
    },
    20_000,
    `${opts.label}: positive control: the editor's change must be persisted`,
  );
  await delay(2 * 800 + 500);
  const p = await c.persistence(opts.admin.cookie, opts.pageId, opts.refusedMarker);
  assert.equal(p.row, false, `${opts.label}: the refused change reached the page row`);
  assert.equal(p.read, false, `${opts.label}: the refused change is in the page a manager reads`);
}
