import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { WebSocket, WebSocketServer } from 'ws';
import { COLLAB_CONTROL, COLLAB_READ_ONLY, readCollabControl, writeCollabControl } from '../../shared/collabControl.pure.js';
import { yEngineFor } from './yjsEngine.js';
import * as Y from 'yjs';
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';
import { docs, setupWSConnection } from './roomRegistry.js';
import * as storage from '../storage.js';
import { resolveIdentity } from '../auth/identity.js';
import { bindToSession } from '../auth/liveConnections.js';
import { isPublicPage } from '../publicSites.js';
import { requestFor as authorizationRequest } from '../authorization/identity.js';
import * as authorization from '../authorization/store.js';
import { liveRank } from '../collabRank.js';
import { watchAccess } from '../authorization/live.js';

import { admitSocketOrigin, admitSocketPrincipal } from '../auth/socketPrincipal.js';
import { prepareSocketAdmission } from '../auth/socketAdmission.js';
// ---------------------------------------------------------------------------
// Auth: session + role on upgrade, and server-side read-only enforcement for
// viewer connections (the UI hiding edit controls is not a guard).
//
// y-protocols/sync.js multiplexes THREE things under top-level messageSync
// (0): messageYjsSyncStep1 (0, a peer announcing its state vector — pure
// information, never mutates anything), messageYjsSyncStep2 (1) and
// messageYjsUpdate (2). Both step2 and update end up calling
// `Y.applyUpdate(doc, ...)` — `readUpdate` is literally `readSyncStep2` under
// another name in that module — so BOTH are how a peer's own edits reach the
// shared doc. A read-only connection is therefore allowed to send: awareness
// frames (top-level type 1 — cursors/presence) and sync step 1 (so it still
// receives everyone else's edits) — never step 2 or update.
// ---------------------------------------------------------------------------

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const SYNC_STEP_1 = 0;

function isReadOnlySafeFrame(raw: ArrayBuffer | Uint8Array): boolean {
  try {
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    const decoder = decoding.createDecoder(bytes);
    const topType = decoding.readVarUint(decoder);
    if (topType === MESSAGE_AWARENESS) return true;
    if (topType === MESSAGE_SYNC) return decoding.readVarUint(decoder) === SYNC_STEP_1;
    return false; // unknown top-level type: fail closed
  } catch {
    return false; // malformed frame: fail closed
  }
}

/**
 * Make the clients' periodic resync (y-websocket `resyncInterval`) work in BOTH
 * directions.
 *
 * y-websocket assumes a reliable transport: a frame the socket swallows is
 * never retransmitted, and the two sides stay diverged until someone
 * reconnects. The client's resync tick sends sync step 1 (its state vector),
 * and the reference server answers with step 2 — which repairs only what the
 * CLIENT is missing. The opposite gap (the server missed the client's edit —
 * exactly what the vite dev proxy's `write EPIPE` produced) stays open.
 *
 * So: whenever a connection announces its state vector, announce ours back.
 * The client answers that with its own diff, and the gap closes. Cost is one
 * state-vector frame per client per resync tick.
 */
function replyWithOwnStateVector(conn: unknown, docName: string): void {
  const doc = docs.get(docName);
  const socket = conn as { readyState?: number; send?: (data: Uint8Array) => void };
  if (!doc || typeof socket.send !== 'function' || socket.readyState !== 1 /* OPEN */) return;
  try {
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MESSAGE_SYNC);
    syncProtocol.writeSyncStep1(encoder, doc as unknown as Y.Doc);
    socket.send(encoding.toUint8Array(encoder));
  } catch (err) {
    // Never let a reliability nicety break a live connection.
    // eslint-disable-next-line no-console
    console.error(`[collab] resync reply failed for ${docName}:`, err);
  }
}

/** True when the frame is a sync step 1 — a peer announcing its state vector. */
function isSyncStep1Frame(raw: ArrayBuffer | Uint8Array): boolean {
  try {
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    const decoder = decoding.createDecoder(bytes);
    if (decoding.readVarUint(decoder) !== MESSAGE_SYNC) return false;
    return decoding.readVarUint(decoder) === SYNC_STEP_1;
  } catch {
    return false;
  }
}

interface MinimalEmitter {
  on(event: string, listener: (...args: unknown[]) => void): unknown;
}

/** Top-level y-protocol message type of a frame, or -1 for a malformed one. */
function frameTopType(raw: ArrayBuffer | Uint8Array): number {
  try {
    const bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    return decoding.readVarUint(decoding.createDecoder(bytes));
  } catch {
    return -1;
  }
}

/** One dispatcher owns control replies; reference Yjs listeners see only admitted data. */
function installCollabDispatch(conn: WebSocket, docName: string, rank: () => number, publicVisitor: boolean): () => void {
  let failed = false;
  const refuse = (id = 0) => {
    if (conn.readyState === conn.OPEN) conn.send(writeCollabControl({ kind: 'refused', id, reason: COLLAB_READ_ONLY }));
  };
  if (publicVisitor) {
    const originalSend = conn.send.bind(conn);
    type SendArgs = Parameters<WebSocket['send']>;
    conn.send = (data: SendArgs[0], options?: SendArgs[1] | SendArgs[2], callback?: SendArgs[2]) => {
      if (data instanceof Uint8Array && frameTopType(data) === MESSAGE_AWARENESS) return;
      if (typeof options === 'function') originalSend(data, options);
      else if (options) originalSend(data, options, callback);
      else originalSend(data, callback);
    };
  }
  const originalEmit = conn.emit.bind(conn);
  conn.emit = (event: string | symbol, ...args: unknown[]): boolean => {
    if (event !== 'message') return originalEmit(event, ...args);
    const raw = args[0];
    const data = raw instanceof ArrayBuffer ? new Uint8Array(raw) : raw;
    if (!(data instanceof Uint8Array)) return false;
    const top = frameTopType(data);
    if (top === COLLAB_CONTROL) {
      const decoder = decoding.createDecoder(data);
      decoding.readVarUint(decoder);
      const frame = readCollabControl(decoder);
      if (!frame || frame.kind !== 'checkpoint' || failed) return false;
      if (rank() < 3) refuse(frame.id);
      else {
        const doc = docs.get(docName);
        if (doc && conn.readyState === conn.OPEN) conn.send(writeCollabControl({ kind: 'accepted', id: frame.id, vector: yEngineFor(doc).encodeStateVector(doc) }));
      }
      return true;
    }
    if (rank() < 3 && !isReadOnlySafeFrame(data)) {
      if (top === MESSAGE_SYNC) refuse();
      return false;
    }
    if (publicVisitor && top !== MESSAGE_SYNC) return false;
    // The reference server catches decode errors internally. Validate update
    // payloads first so a failed dispatch cannot be followed by acceptance.
    if (top === MESSAGE_SYNC) {
      try {
        const decoder = decoding.createDecoder(data);
        decoding.readVarUint(decoder);
        const op = decoding.readVarUint(decoder);
        const payload = decoding.readVarUint8Array(decoder);
        if (op === 0) Y.decodeStateVector(payload);
        else if (op === 1 || op === 2) Y.decodeUpdate(payload);
        else throw new Error('Invalid sync operation');
        if (decoder.pos !== decoder.arr.length) throw new Error('Invalid sync frame');
      } catch { failed = true; return false; }
    }
    try { return originalEmit(event, ...args); }
    catch { failed = true; return false; }
  };
  if (rank() < 3) refuse();
  return refuse;
}

function rejectUpgrade(socket: { write: (chunk: string) => void; destroy: () => void }, status: number, statusText: string): void {
  socket.write(`HTTP/1.1 ${status} ${statusText}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

export function collabUpgradeHandler(wss: WebSocketServer, ensureDocSeeded: (docName: string) => Promise<void>, isDocSeeded: (docName: string) => boolean) {
  return (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://internal');
      if (!url.pathname.startsWith('/collab')) return;
      if (!admitSocketOrigin(req, socket)) return;
      const docName = decodeURIComponent(url.pathname.replace(/^\/collab\/?/, ''));
      if (!docName) {
        rejectUpgrade(socket, 400, 'Bad Request');
        return;
      }

      // The room name is a page id — there is no legitimate room for an unknown one.
      const entry = await storage.getEntry(docName);
      if (!entry) {
        rejectUpgrade(socket, 404, 'Not Found');
        return;
      }

      if (entry.kind === 'pdf' || entry.kind === 'office' || entry.kind === 'base' || entry.kind === 'artifact') {
        rejectUpgrade(socket, 400, 'Bad Request');
        return;
      }

      // Cookie session only (DEV-PLAN round 7: "WS /collab does NOT accept a PAT").
      const identity = await resolveIdentity(req.headers, 'socket');
      if (!admitSocketPrincipal(identity, req, url, wss, socket, head)) return;
      await prepareSocketAdmission(identity, req, socket, async () => {
        const user = identity?.user ?? null;

        const authRequest = await authorizationRequest(user, url.searchParams.get('share') ?? undefined);
        const resource = await authorization.id('node', docName);
        let rank = await liveRank(user, entry, authRequest, resource);
        if (rank === 0 || (!identity && (req.headers.cookie || req.headers.authorization))) {
          rejectUpgrade(socket, identity ? 404 : 401, identity ? 'Not Found' : 'Unauthorized');
          return;
        }
        const publicVisitor = !identity && !url.searchParams.has('share');
        if (publicVisitor && !(await isPublicPage(entry))) { rejectUpgrade(socket, 404, 'Not Found'); return; }
        const role = rank >= 4 ? 'admin' : rank >= 3 ? 'editor' : 'viewer';
        const guestIdentity = identity ? undefined : { name: 'Public visitor', email: 'guest@example.com' };

        // Round 8 P0 fix: seed (or await another connection's already-in-flight
        // seed of) this doc BEFORE handing off to setupWSConnection — see
        // ensureDocSeeded's doc comment above for the full story. Applies
        // identically whether `user` or `guestIdentity` got us here; this was
        // never actually a cookie-vs-share divergence.
        try {
          await ensureDocSeeded(docName);
        } catch (err) {
          // eslint-disable-next-line no-console
          console.error(`[collab] failed to seed doc ${docName} before accepting a connection:`, err);
          rejectUpgrade(socket, 500, 'Internal Server Error');
          return;
        }

        authRequest.now = Date.now();
        rank = await liveRank(user, entry, authRequest, resource);
        if (rank === 0) { rejectUpgrade(socket, 404, 'Not Found'); return; }

        return () => wss.handleUpgrade(req, socket, head, (conn) => {
          // The last other client can leave while this admission awaits. Its
          // room then closes, and setupWSConnection would open a new room that
          // was never seeded: the save seatbelt refuses every write of such a
          // room. Send the client back to connect again; its next upgrade seeds.
          if (!isDocSeeded(docName)) { conn.close(1013, 'room closed during admission'); return; }
          // Ends with its session: sign-out or disable.
          if (identity) (conn as MinimalEmitter).on('close', bindToSession(identity, conn));
          const refuse = installCollabDispatch(conn, docName, () => rank, publicVisitor);
          void watchAccess(authRequest, resource, rank, next => {
            const lostEdit = rank >= 3 && next > 0 && next < 3;
            rank = next;
            if (!next) conn.close(4403, 'access ended');
            else if (lostEdit) refuse();
          }).then(unwatch => { if (conn.readyState === conn.CLOSED) unwatch(); else conn.on('close', unwatch); });
          setupWSConnection(conn, req, { docName });
          // After setupWSConnection, so our listener runs alongside its own.
          (conn as MinimalEmitter).on('message', (...args: unknown[]) => {
            const raw = args[0] as ArrayBuffer | Uint8Array;
            if (isSyncStep1Frame(raw)) replyWithOwnStateVector(conn, docName);
          });
        });
      });
    })().catch(() => rejectUpgrade(socket, 500, 'Internal Server Error'));
  };
}
