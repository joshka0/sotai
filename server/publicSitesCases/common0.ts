import { browserWebSocket, browserSocketPolyfill } from '../auth/testSocket.js';
import Fastify, { type FastifyInstance } from "fastify";
import * as fastifyCookieModule from "@fastify/cookie";
import WS from "ws";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as decoding from "lib0/decoding";
import * as encoding from "lib0/encoding";
import type { TreeNode } from "../../shared/contracts.js";
import { HttpError } from "../errors.js";
import { registerFileRoutes } from "../fileAccess.js";
import { registerPublicSiteRoutes } from "../publicSiteRoutes.js";


export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  registerPublicSiteRoutes(app);
  await app.register(registerFileRoutes); // exactly as server/index.ts registers it
  await app.ready();

  return app;
}


/** Opens an anonymous WS to `pageId`'s room and reports whether the server let it in. */
export async function wsAdmits(port: number, pageId: string): Promise<boolean> {
  const doc = new Y.Doc();

  const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, pageId, doc, {
    WebSocketPolyfill: browserSocketPolyfill(),
    connect: true,
    disableBc: true,
  });

  try {
    return await new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('neither synced nor closed in time')), 8000);
      provider.on('sync', (synced: boolean) => {
        if (!synced) return;
        clearTimeout(timer);
        resolve(true);
      });
      provider.on('connection-close', () => {
        clearTimeout(timer);
        resolve(false);
      });
    });
  } finally {
    provider.destroy();
  }
}





// y-protocol top-level message types (server/collab.ts: MESSAGE_SYNC / MESSAGE_AWARENESS).
export const MSG_SYNC = 0;

export const MSG_AWARENESS = 1;

// y-protocol sync sub-types.
export const SYNC_STEP_1 = 0;

export const SYNC_STEP_2 = 1;


export interface SeenFrame {
  /** Top-level varuint type (0 = sync, 1 = awareness). */
  type: number;
  /** Sync sub-type for a sync frame, -1 otherwise. */
  sub: number;
}


/** A raw anonymous collab socket on `pageId`'s room that records every frame it receives. */
export interface RawVisitor {
  frames: SeenFrame[];
  send(frame: Uint8Array): void;
  close(): void;
}


export function syncStep1Frame(): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, MSG_SYNC);
  syncProtocol.writeSyncStep1(enc, new Y.Doc());

  return encoding.toUint8Array(enc);
}


export function awarenessFrame(awareness: awarenessProtocol.Awareness): Uint8Array {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, MSG_AWARENESS);
  encoding.writeVarUint8Array(enc, awarenessProtocol.encodeAwarenessUpdate(awareness, [awareness.clientID]));

  return encoding.toUint8Array(enc);
}


export async function openRawVisitor(port: number, pageId: string): Promise<RawVisitor> {
  const ws = new (browserWebSocket())(`ws://127.0.0.1:${port}/collab/${pageId}`);
  ws.binaryType = 'nodebuffer';
  const frames: SeenFrame[] = [];
  ws.on('message', (data: Buffer) => {
    const dec = decoding.createDecoder(new Uint8Array(data));
    const type = decoding.readVarUint(dec);
    frames.push({ type, sub: type === MSG_SYNC ? decoding.readVarUint(dec) : -1 });
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('visitor socket did not open in time')), 8000);
    ws.once('open', () => {
      clearTimeout(timer);
      resolve();
    });
    ws.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
  ws.send(syncStep1Frame()); // what a real client announces first (a read-only viewer may send this)

  return { frames, send: (frame) => ws.send(frame), close: () => ws.close() };
}


export async function until(check: () => boolean, what: string, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }

  throw new Error(`timed out waiting for: ${what}`);
}


export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));


export function flatten(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

