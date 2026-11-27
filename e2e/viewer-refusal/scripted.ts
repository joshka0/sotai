// A scripted collaboration server for the client-acknowledgement cases. It speaks
// y-websocket sync like the real server and the ADR 0034 control frames by hand.
// A case decides, per request, whether to accept, refuse or stay silent, and can
// deliver frames late or twice. The client side is the real web code.
import { setTimeout as delay } from 'node:timers/promises';
import { WebSocketServer, type WebSocket } from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import fs from 'node:fs';
import path from 'node:path';
import { PrincipalWebsocketProvider } from '../../web/src/app/PrincipalWebsocketProvider.ts';
import { trackServerAck, type ServerAck } from '../../web/src/app/collabAck.ts';
import { checkpointAccepted, parse, refusal, stepOne, stepTwo, updateFrame, type Parsed } from './wire.ts';

export const BASE_TEXT = 'Quarterly budget review.\n\nFinance needs the revised travel numbers before Friday.\n';

export class Conn {
  readonly requests: number[] = [];
  readonly framesIn: Array<{ at: number; parsed: Parsed; bytes: Uint8Array }> = [];
  /** Whether this connection's sync step 2 and updates reach the room. Fixed when the socket opens. */
  writable: boolean;
  constructor(
    readonly ws: WebSocket,
    readonly script: Script,
  ) {
    this.writable = script.writable;
  }
  raw(bytes: Uint8Array) {
    if (this.ws.readyState === 1) this.ws.send(bytes);
  }
  /** The room's current state vector as a sync step 1 frame (a resync reply). Not sent. */
  step1Bytes(): Uint8Array {
    const e = encoding.createEncoder();
    encoding.writeVarUint(e, 0);
    syncProtocol.writeSyncStep1(e, this.script.doc);

    return encoding.toUint8Array(e);
  }
  sendStep1() {
    this.raw(this.step1Bytes());
  }
  accept(id: number, vector = Y.encodeStateVector(this.script.doc)) {
    this.raw(checkpointAccepted(id, vector));
  }
  refuse(id: number) {
    this.raw(refusal(id));
  }
  /** Another editor's change reaches this client as an ordinary update. */
  broadcastEdit(change: (t: Y.Text) => void) {
    let captured: Uint8Array | undefined;
    this.script.doc.once('update', (u: Uint8Array) => {
      captured = u;
    });
    change(this.script.doc.getText('content'));
    this.raw(updateFrame(captured!));
  }
  close() {
    this.ws.terminate();
  }
  stepOneCount() {
    return this.framesIn.filter((f) => f.parsed.kind === 'sync' && f.parsed.sub === 0).length;
  }
  stepTwoIndex() {
    return this.framesIn.findIndex((f) => f.parsed.kind === 'sync' && f.parsed.sub === 1);
  }
  firstRequestIndex() {
    return this.framesIn.findIndex((f) => f.parsed.kind === 'control' && f.parsed.op === 0);
  }
}

export class Script {
  readonly doc = new Y.Doc();
  readonly conns: Conn[] = [];
  /** Answer sync step 1 with step 2 and the room's own step 1, like the real server. */
  autoSync = true;
  /** New connections apply what clients send. */
  writable = true;
  /** Send `[4,2,0,0]` when a connection opens and whenever it drops a client change. */
  refuseDropped = false;
  /** Answer every checkpoint request at once: accepted for writers, refused otherwise. */
  autoAnswer = false;
  private constructor(private readonly wss: WebSocketServer) {
    this.doc.getText('content').insert(0, BASE_TEXT);
    wss.on('connection', (ws) => this.onConnection(ws));
  }
  static async start(): Promise<Script> {
    const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await new Promise<void>((resolve) => wss.once('listening', () => resolve()));

    return new Script(wss);
  }
  get url() {
    return `ws://127.0.0.1:${(this.wss.address() as { port: number }).port}`;
  }
  get text() {
    return this.doc.getText('content').toString();
  }
  get conn() {
    return this.conns[this.conns.length - 1];
  }
  private onConnection(ws: WebSocket) {
    const conn = new Conn(ws, this);
    this.conns.push(conn);
    ws.binaryType = 'nodebuffer';

    if (this.refuseDropped && !conn.writable) conn.refuse(0);
    ws.on('message', (data: Buffer) => {
      const bytes = new Uint8Array(data);
      const parsed = parse(bytes);
      conn.framesIn.push({ at: Date.now(), parsed, bytes });

      if (parsed.kind === 'sync') this.onSync(conn, bytes, parsed.sub);
      else if (parsed.kind === 'control' && parsed.op === 0) {
        conn.requests.push(parsed.id);

        if (this.autoAnswer) {
          if (conn.writable) conn.accept(parsed.id);
          else conn.refuse(parsed.id);
        }
      }
    });
    ws.on('error', () => undefined);
  }
  /** Answers the sync step 1 frames a connection sent while `autoSync` was off, as the server would have. */
  release(conn: Conn) {
    this.autoSync = true;

    for (const f of conn.framesIn) if (f.parsed.kind === 'sync' && f.parsed.sub === 0) this.onSync(conn, f.bytes, 0);
  }
  private onSync(conn: Conn, bytes: Uint8Array, sub: number) {
    const d = decoding.createDecoder(bytes);
    decoding.readVarUint(d);
    decoding.readVarUint(d);

    if (sub === 0) {
      if (!this.autoSync) return;
      const theirs = decoding.readVarUint8Array(d);
      const e = encoding.createEncoder();
      encoding.writeVarUint(e, 0);
      encoding.writeVarUint(e, 1);
      encoding.writeVarUint8Array(e, Y.encodeStateAsUpdate(this.doc, theirs));
      conn.raw(encoding.toUint8Array(e));
      conn.sendStep1();

      return;
    }

    const update = decoding.readVarUint8Array(d);

    if (conn.writable) Y.applyUpdate(this.doc, update, conn);
    else if (this.refuseDropped) conn.refuse(0);
  }
  async stop() {
    for (const c of this.conns) c.ws.terminate();
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
  }
}

export async function until(check: () => boolean, ms: number, label: string) {
  const deadline = Date.now() + ms;

  while (Date.now() < deadline) {
    if (check()) return;
    await delay(25);
  }

  throw new Error(`${label} (waited ${ms} ms)`);
}

export interface Client {
  doc: Y.Doc;
  provider: PrincipalWebsocketProvider;
  ack: ServerAck;
  text: Y.Text;
  edit: Edits;
  stop(): void;
}

export interface Edits {
  insert(at: number, s: string): void;
  append(s: string): void;
  delete(at: number, n: number): void;
  replace(at: number, n: number, s: string): void;
  deleteAll(): void;
}

const APP = path.resolve(import.meta.dirname, '../../web/src/app');

const OWNER = '00000000-0000-4000-8000-0000000000a1';

let principalSet = false;

/**
 * Gives the web client the signed-in owner the way each build does, detected from the source tree.
 * Foldkit (`main`) binds the owner to a session generation (ADR 0021 build lifetimes);
 * React binds it through `observePrincipal`.
 */
async function signIn(): Promise<void> {
  if (principalSet) return;
  const generation = path.join(APP, 'fk/session/unauthorized.ts');

  if (fs.existsSync(generation)) {
    const { installSession } = await import(/* @vite-ignore */ generation);
    installSession({ instance: 'viewer-refusal-gate', generation: 1 }, () => undefined, OWNER);
  } else {
    const { observePrincipal } = await import(/* @vite-ignore */ path.join(APP, 'expectedPrincipal.ts'));
    observePrincipal(OWNER);
  }

  principalSet = true;
}

/**
 * The browser's own stack: PrincipalWebsocketProvider, Y.Doc and trackServerAck
 * from web/src/app, against the scripted server. `before` runs on the doc before
 * the tracker exists (a copy loaded from disk early); `after` runs once it exists.
 */
export async function openClient(
  script: Script,
  hooks: { before?: (doc: Y.Doc) => void; after?: (doc: Y.Doc) => void; connect?: boolean; sync?: boolean } = {},
): Promise<Client> {
  await signIn();
  const doc = new Y.Doc();
  hooks.before?.(doc);
  const provider = new PrincipalWebsocketProvider(script.url, 'room', doc, { connect: false, resyncInterval: -1 });
  const ack = trackServerAck(provider, doc);
  hooks.after?.(doc);

  if (hooks.connect !== false) provider.connect();
  const text = doc.getText('content');

  const edit: Edits = {
    insert: (at, s) => text.insert(at, s),
    append: (s) => text.insert(text.length, s),
    delete: (at, n) => text.delete(at, n),
    deleteAll: () => text.delete(0, text.length),
    replace: (at, n, s) => {
      doc.transact(() => {
        text.delete(at, n);
        text.insert(at, s);
      });
    },
  };

  if (hooks.connect !== false && hooks.sync !== false) await until(() => provider.synced, 10_000, 'the client never synced with the scripted server');

  return {
    doc,
    provider,
    ack,
    text,
    edit,
    stop() {
      try {
        ack.dispose();
      } catch {
        /* disposed */
      }

      provider.destroy();
      doc.destroy();
    },
  };
}

/** A copy of the room as an earlier session left it on disk, with `change` applied: a Yjs update. */
export function snapshot(script: Script, change: (t: Y.Text) => void): Uint8Array {
  const copy = new Y.Doc();
  Y.applyUpdate(copy, Y.encodeStateAsUpdate(script.doc));
  change(copy.getText('content'));

  return Y.encodeStateAsUpdate(copy);
}

export { stepOne, stepTwo };
