import assert from 'node:assert/strict';
import { once } from 'node:events';
import WebSocket from 'ws';
import * as Y from 'yjs';
import * as sync from 'y-protocols/sync';
import { Awareness, encodeAwarenessUpdate } from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import type { API } from './http.ts';
import type { Target } from './fixtures.ts';

export async function presence(api: API, target: Target) {
  const url = new URL(`/collab/${target.page}`, api.stack.base.replace('http:', 'ws:'));
  url.searchParams.set('expectedPrincipal', `user:${target.id}`);
  const socket = new WebSocket(url, { headers: { Cookie: target.cookie, Origin: api.stack.base }, handshakeTimeout: 5000 });
  const doc = new Y.Doc(); const awareness = new Awareness(doc);
  let resolveSynced: () => void = () => {};

  const synced = new Promise<void>(resolve => { resolveSynced = resolve; });
  socket.on('message', raw => {
    const data = Buffer.isBuffer(raw) ? raw : Array.isArray(raw) ? Buffer.concat(raw) : Buffer.from(raw);
    const decoder = decoding.createDecoder(data);

    if (decoding.readVarUint(decoder) !== 0) return;
    const encoder = encoding.createEncoder(); encoding.writeVarUint(encoder, 0);
    const type = sync.readSyncMessage(decoder, encoder, doc, socket);

    if (encoding.length(encoder) > 1) socket.send(encoding.toUint8Array(encoder));

    if (type === sync.messageYjsSyncStep2) resolveSynced();
  });
  const close = () => { socket.terminate(); awareness.destroy(); doc.destroy(); };

  try {
    await once(socket, 'open');
    const encoder = encoding.createEncoder(); encoding.writeVarUint(encoder, 0); sync.writeSyncStep1(encoder, doc); socket.send(encoding.toUint8Array(encoder));
    let timeout: ReturnType<typeof setTimeout> | undefined;

    try { await Promise.race([synced, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('presence positive control did not synchronize')), 5000); })]); }
    finally { clearTimeout(timeout); }

    const text = doc.getText('content'); assert.ok(text.length > 8, 'presence synced real page text');

    return { close, isOpen: () => socket.readyState === WebSocket.OPEN, show() {
      awareness.setLocalState({ user: { id: target.id, name: target.name, color: '#d9480f', colorLight: '#d9480f33' }, cursor: { anchor: Y.createRelativePositionFromTypeIndex(text, 2), head: Y.createRelativePositionFromTypeIndex(text, 7) } });
      const encoder = encoding.createEncoder(); encoding.writeVarUint(encoder, 1); encoding.writeVarUint8Array(encoder, encodeAwarenessUpdate(awareness, [doc.clientID])); socket.send(encoding.toUint8Array(encoder));
    } };
  } catch (error) { close(); throw error; }
}
