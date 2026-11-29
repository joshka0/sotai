// A minimal y-websocket client of `/collab/:id`: sync step 1 on open, answers the server's sync
// messages, sends every local change as an update. The text of a document room is `getText('content')`.

import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import { type World, type Person } from './client.ts';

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
  close() { this.socket.terminate(); }
}

const open = new Set<WebSocket>();

export function closeSockets() { for (const s of open) s.terminate(); open.clear(); }

export async function connect(w: World, pageId: string, who: Person = w.admin): Promise<Live> {
  const url = new URL(`/collab/${encodeURIComponent(pageId)}`, w.base.replace('http:', 'ws:'));
  const socket = new WebSocket(url, { headers: { Cookie: who.cookie, Origin: w.base }, handshakeTimeout: 10_000 });
  open.add(socket);
  const live = new Live(socket);

  const status = await new Promise<number>((resolve, reject) => {
    socket.once('open', () => resolve(101));
    socket.once('unexpected-response', (_req, response) => { response.resume(); socket.terminate(); resolve(response.statusCode ?? 0); });
    socket.once('error', (err) => { if (!String(err.message).includes('closed before the connection was established')) reject(err); });
  });

  assert.equal(status, 101, `collab upgrade must open (got ${status})`);
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, 0);
  syncProtocol.writeSyncStep1(encoder, live.doc);
  socket.send(encoding.toUint8Array(encoder));
  await Promise.race([live.synced, delay(15_000).then(() => assert.fail('no sync from the collab server within 15 s'))]);

  return live;
}
