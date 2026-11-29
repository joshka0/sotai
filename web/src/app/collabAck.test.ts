/**
 * Server acknowledgement (collabAck.ts) under ADR 0034: only a matching,
 * accepted checkpoint (wire type 4) of the current socket confirms local work;
 * a refusal is final for the work it covers; ordinary sync never confirms.
 *
 * The provider is a small fake that follows y-websocket's contract: the
 * per-instance `messageHandlers` table indexed by the top-level message type,
 * the socket, the `sync`/`status` events, and the provider's own doc-update
 * forwarder (it sends every update that did not come from the provider, before
 * any later 'update' listener runs). Server frames are built here with lib0
 * from the ADR table, not from product code. The real provider, socket and
 * server are covered by e2e/viewer-refusal.
 */
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as syncProtocol from 'y-protocols/sync';
import * as Y from 'yjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebsocketProvider } from 'y-websocket';
import { stateVectorCovered, trackServerAck } from './collabAck';

const CONTROL = 4;

const OP_REQUEST = 0;

const OP_ACCEPTED = 1;

const OP_REFUSED = 2;

const READ_ONLY = 0;

type Handler = (encoder: encoding.Encoder, decoder: decoding.Decoder, provider: unknown, emitSynced: boolean, messageType: number) => void;

function varUints(...values: number[]): Uint8Array {
  const e = encoding.createEncoder();

  for (const v of values) encoding.writeVarUint(e, v);

  return encoding.toUint8Array(e);
}

/** Server to client: `varUint(4), varUint(1), varUint(id), varUint8Array(stateVector)`. */
function acceptedFrame(id: number, server: Y.Doc): Uint8Array {
  const e = encoding.createEncoder();
  encoding.writeVarUint(e, CONTROL);
  encoding.writeVarUint(e, OP_ACCEPTED);
  encoding.writeVarUint(e, id);
  encoding.writeVarUint8Array(e, Y.encodeStateVector(server));

  return encoding.toUint8Array(e);
}

/** Server to client: `varUint(4), varUint(2), varUint(id), varUint(0)`. Id 0 is the unsolicited refusal `[4,2,0,0]`. */
const refusedFrame = (id: number) => varUints(CONTROL, OP_REFUSED, id, READ_ONLY);

function fakeProvider(doc: Y.Doc) {
  const sent: Uint8Array[] = [];
  const original = vi.fn<Handler>();
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();

  const provider = {
    messageHandlers: [original] as Handler[],
    wsconnected: true,
    synced: true,
    ws: { readyState: 1, send: (data: Uint8Array) => sent.push(data) },
    on(event: string, fn: (...args: unknown[]) => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(fn);
    },
    off(event: string, fn: (...args: unknown[]) => void) {
      listeners.get(event)?.delete(fn);
    },
    emit(event: string, ...args: unknown[]) {
      for (const fn of listeners.get(event) ?? []) fn(...args);
    },
  };

  // y-websocket's `_updateHandler`: registered in its constructor, so before the tracker's listener.
  doc.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin === provider) return;
    const frame = encoding.createEncoder();
    encoding.writeVarUint(frame, 0);
    syncProtocol.writeUpdate(frame, update);
    sent.push(encoding.toUint8Array(frame));
  });

  /** y-websocket's `readMessage`: read the type, then hand the rest to that type's handler. */
  const deliver = (bytes: Uint8Array) => {
    const decoder = decoding.createDecoder(bytes);
    const type = decoding.readVarUint(decoder);
    provider.messageHandlers[type]?.(encoding.createEncoder(), decoder, provider, true, type);
  };

  /** A sync step 1 carrying `server`'s state vector: an ordinary resync reply. */
  const deliverStep1 = (server: Y.Doc) => {
    const frame = encoding.createEncoder();
    encoding.writeVarUint(frame, 0);
    syncProtocol.writeSyncStep1(frame, server);
    deliver(encoding.toUint8Array(frame));
  };

  /** Checkpoint request ids this client wrote to the socket, in order. A request must be exactly `[4, 0, id]`. */
  const requests = (): number[] =>
    sent.flatMap((bytes) => {
      const d = decoding.createDecoder(bytes);

      if (decoding.readVarUint(d) !== CONTROL) return [];
      const op = decoding.readVarUint(d);
      const id = decoding.readVarUint(d);
      expect(op).toBe(OP_REQUEST);
      expect(decoding.hasContent(d)).toBe(false);

      return [id];
    });

  const frameIndex = (matches: (bytes: Uint8Array) => boolean) => sent.findIndex(matches);

  return { provider, sent, original, deliver, deliverStep1, requests, frameIndex, asProvider: provider as unknown as WebsocketProvider };
}

type Fake = ReturnType<typeof fakeProvider>;

/** Waits (real timers) until the client has written `n` checkpoint requests; returns the newest id. */
async function newestRequest(fake: Fake, n = 1): Promise<number> {
  await vi.waitFor(() => expect(fake.requests().length).toBeGreaterThanOrEqual(n), { timeout: 2_000 });

  return fake.requests().at(-1)!;
}

/** Hands the server everything `doc` holds, as the live room would after receiving the update frames. */
const serverTakes = (server: Y.Doc, doc: Y.Doc) => Y.applyUpdate(server, Y.encodeStateAsUpdate(doc));

/** Gives pending microtasks and a short real delay to run; used where a frame must NOT change anything. */
const quiet = () => new Promise<void>((resolve) => setTimeout(resolve, 50));

const settle = <T>(promise: Promise<T>, ms: number) =>
  Promise.race([promise, new Promise<'still pending'>((resolve) => setTimeout(() => resolve('still pending'), ms))]);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('stateVectorCovered', () => {
  it('needs every client of the local vector at least as far on the remote', () => {
    expect(stateVectorCovered(new Map([[1, 5]]), new Map([[1, 5], [2, 3]]))).toBe(true);
    expect(stateVectorCovered(new Map([[1, 6]]), new Map([[1, 5]]))).toBe(false);
    expect(stateVectorCovered(new Map([[1, 1]]), null)).toBe(false);
    expect(stateVectorCovered(new Map(), null)).toBe(true);
  });
});

describe('trackServerAck', () => {
  it('a local edit stays unconfirmed until an accepted checkpoint carries a state vector that covers it', async () => {
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    expect(ack.isConfirmed()).toBe(true); // nothing typed

    doc.getText('content').insert(0, 'typed');
    expect(ack.isConfirmed()).toBe(false);

    // The server answers the checkpoint, but its vector lacks the edit (it was lost on the way).
    void ack.whenConfirmed(1_000);
    const first = await newestRequest(fake);
    fake.deliver(acceptedFrame(first, server));
    await quiet();
    expect(ack.isConfirmed()).toBe(false);

    // The edit reaches the server; the next checkpoint's acceptance covers it.
    serverTakes(server, doc);
    void ack.whenConfirmed(1_000);
    const second = await newestRequest(fake, 2);
    expect(second).not.toBe(first);
    fake.deliver(acceptedFrame(second, server));
    await vi.waitFor(() => expect(ack.isConfirmed()).toBe(true));
    ack.dispose();
  });

  it('ordinary sync frames still reach the original sync handler untouched', () => {
    const doc = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    fake.deliverStep1(new Y.Doc());
    fake.deliverStep1(new Y.Doc());
    expect(fake.original).toHaveBeenCalledTimes(2);
    // y-websocket has already read the top-level type: the decoder starts at the sync sub-type.
    expect(decoding.readVarUint(fake.original.mock.calls[1][1])).toBe(syncProtocol.messageYjsSyncStep1);
    ack.dispose();
  });

  it('writes a checkpoint request after the local update frame and never for a change that came from the server', async () => {
    vi.useFakeTimers();
    const doc = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);

    const other = new Y.Doc();
    other.getText('content').insert(0, 'from server');
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(other), fake.asProvider);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fake.requests()).toEqual([]);

    doc.getText('content').insert(0, 'mine ');
    await vi.advanceTimersByTimeAsync(2_000);
    const ids = fake.requests();
    expect(ids.length).toBeGreaterThanOrEqual(1);
    expect(ids[0]).toBeGreaterThanOrEqual(1); // id 0 names the unsolicited refusal: never requested
    const isUpdate = (b: Uint8Array) => b[0] === 0 && b[1] === syncProtocol.messageYjsUpdate;
    const isRequest = (b: Uint8Array) => b[0] === CONTROL;
    // A checkpoint that overtook its update would confirm work the server has not seen.
    expect(fake.frameIndex(isUpdate)).toBeGreaterThanOrEqual(0);
    expect(fake.frameIndex(isUpdate)).toBeLessThan(fake.frameIndex(isRequest));
    ack.dispose();
  });

  it('steady typing against a healthy server keeps moving the oldest unconfirmed time forward', async () => {
    vi.useFakeTimers();
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    let answered = 0;

    for (let i = 0; i < 50; i++) {
      doc.getText('content').insert(0, 'k');
      serverTakes(server, doc);
      await vi.advanceTimersByTimeAsync(100);

      for (const id of fake.requests().slice(answered)) fake.deliver(acceptedFrame(id, server));
      answered = fake.requests().length;
    }

    // Five seconds of typing without a pause: debounced checkpoints would never have been sent.
    const ids = fake.requests();
    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort((a, b) => a - b)).toEqual(ids);
    const since = ack.pendingSince();
    expect(since === null || Date.now() - since < 1_500).toBe(true);
    ack.dispose();
  });

  it('whenConfirmed resolves true on a matching acceptance, or false on timeout', async () => {
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    doc.getText('content').insert(0, 'x');
    expect(await ack.whenConfirmed(20)).toBe(false);

    const pending = ack.whenConfirmed(1_000);
    serverTakes(server, doc);
    const id = await newestRequest(fake, 2);
    fake.deliver(acceptedFrame(id, server));
    expect(await pending).toBe(true);
    ack.dispose();
  });

  it('pendingSince moves forward as a checkpoint confirms older edits, even while newer ones keep coming', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(1_000_000);
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    expect(ack.pendingSince()).toBeNull();
    doc.getText('content').insert(0, 'a');
    expect(ack.pendingSince()).toBe(1_000_000);

    // The checkpoint follows the first edit; a second one is typed before the reply arrives.
    void ack.whenConfirmed(60_000);
    await vi.advanceTimersByTimeAsync(0);
    const id = fake.requests().at(-1)!;
    expect(id).toBeGreaterThanOrEqual(1);
    serverTakes(server, doc);
    vi.setSystemTime(1_001_000);
    doc.getText('content').insert(1, 'b');
    fake.deliver(acceptedFrame(id, server));
    await vi.advanceTimersByTimeAsync(0);
    expect(ack.isConfirmed()).toBe(false);
    expect(ack.pendingSince()).toBe(1_001_000);
    ack.dispose();
  });

  it('a peer typing does not make this tab unconfirmed (only its own updates count)', async () => {
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    doc.getText('content').insert(0, 'mine');
    serverTakes(server, doc);
    void ack.whenConfirmed(1_000);
    fake.deliver(acceptedFrame(await newestRequest(fake), server));
    await vi.waitFor(() => expect(ack.isConfirmed()).toBe(true));

    const peer = new Y.Doc();
    Y.applyUpdate(peer, Y.encodeStateAsUpdate(server));
    peer.getText('content').insert(0, 'peer typed ');
    // Relayed by the server with the provider as origin, before the server's next vector reaches us.
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer, Y.encodeStateVector(doc)), fake.asProvider);
    expect(ack.isConfirmed()).toBe(true);
    expect(ack.pendingSince()).toBeNull();
    ack.dispose();
  });

  it("a copy loaded from disk (another origin) counts as this tab's own until a checkpoint shows the server has it", async () => {
    const doc = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    const old = new Y.Doc();
    old.getText('content').insert(0, 'typed offline last week');
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(old), 'indexeddb');
    expect(ack.isConfirmed()).toBe(false);

    const server = new Y.Doc();
    serverTakes(server, doc);
    void ack.whenConfirmed(1_000);
    fake.deliver(acceptedFrame(await newestRequest(fake), server));
    await vi.waitFor(() => expect(ack.isConfirmed()).toBe(true));
    ack.dispose();
  });

  it('a pure delete is unconfirmed until its own checkpoint is accepted; resync replies never confirm it', async () => {
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    doc.getText('content').insert(0, 'abc');
    serverTakes(server, doc);
    void ack.whenConfirmed(1_000);
    fake.deliver(acceptedFrame(await newestRequest(fake), server));
    await vi.waitFor(() => expect(ack.isConfirmed()).toBe(true));

    doc.getText('content').delete(0, 1);
    expect(ack.isConfirmed()).toBe(false);
    // A deletion changes no state vector, so a resync reply whose vector already covers us says nothing about it.
    fake.deliverStep1(server);
    await quiet();
    expect(ack.isConfirmed()).toBe(false);

    const wait = ack.whenConfirmed(1_000);
    const id = await newestRequest(fake, 2);
    serverTakes(server, doc);
    fake.deliverStep1(server); // replies that overtake the checkpoint's own answer
    fake.deliverStep1(server);
    await quiet();
    expect(ack.isConfirmed()).toBe(false);
    expect(await settle(wait, 30)).toBe('still pending');

    fake.deliver(acceptedFrame(id, server));
    expect(await wait).toBe(true);
    expect(ack.isConfirmed()).toBe(true);
    ack.dispose();
  });

  it('what the doc already holds when tracking starts must be confirmed too (sync engine order: load, then track)', async () => {
    const server = new Y.Doc();
    server.getText('content').insert(0, 'on the server');
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.encodeStateAsUpdate(server));
    doc.getText('content').insert(0, 'offline edit ');
    doc.getText('content').delete(0, 1); // and a deletion
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    expect(ack.isConfirmed()).toBe(false);

    // The server answers a checkpoint without ever having taken the offline work.
    const first = ack.whenConfirmed(150);
    fake.deliver(acceptedFrame(await newestRequest(fake), server));
    expect(await first).toBe(false);
    expect(ack.isConfirmed()).toBe(false);

    serverTakes(server, doc);
    const second = ack.whenConfirmed(1_000);
    fake.deliver(acceptedFrame(await newestRequest(fake, 2), server));
    expect(await second).toBe(true);
    expect(ack.isConfirmed()).toBe(true);
    ack.dispose();
  });

  it('a refusal ends pending waits at once and keeps the refused work unconfirmed through later sync and acceptance', async () => {
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    doc.getText('content').insert(0, 'Refused line.\n');
    doc.getText('content').delete(0, 3);
    const wait = ack.whenConfirmed(10_000);
    const id = await newestRequest(fake);

    fake.deliver(refusedFrame(id));
    expect(await settle(wait, 1_000)).toBe(false);
    expect(ack.isConfirmed()).toBe(false);
    expect(ack.pendingSince()).not.toBeNull();

    serverTakes(server, doc); // even a server that now holds everything cannot confirm refused work on this socket
    fake.deliverStep1(server);
    fake.deliver(acceptedFrame(id, server));
    await quiet();
    expect(ack.isConfirmed()).toBe(false);
    expect(ack.pendingSince()).not.toBeNull();
    expect(await ack.whenConfirmed(100)).toBe(false);
    ack.dispose();
  });

  it('an unsolicited refusal keeps work typed before it unconfirmed, and reports nothing for an untouched session', async () => {
    const untouched = new Y.Doc();
    const viewer = fakeProvider(untouched);
    const viewerAck = trackServerAck(viewer.asProvider, untouched);
    viewer.deliver(refusedFrame(0)); // `[4,2,0,0]`, sent when a read-only connection opens
    expect(viewerAck.isConfirmed()).toBe(true);
    expect(viewerAck.pendingSince()).toBeNull();
    viewerAck.dispose();

    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    doc.getText('content').insert(0, 'typed offline');
    fake.deliver(refusedFrame(0));
    expect(ack.isConfirmed()).toBe(false);
    serverTakes(server, doc);
    const wait = ack.whenConfirmed(300);
    fake.deliver(acceptedFrame(await newestRequest(fake), server));
    expect(await wait).toBe(false);
    expect(ack.isConfirmed()).toBe(false);
    ack.dispose();
  });

  it('a throwing listener never escapes into the doc update', () => {
    const doc = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    ack.subscribe(() => {
      throw new Error('listener bug');
    });
    expect(() => doc.getText('content').insert(0, 'x')).not.toThrow();
    ack.dispose();
  });

  it('dispose ends a pending wait unsuccessfully, leaves no timer, and ignores late frames', async () => {
    vi.useFakeTimers();
    const doc = new Y.Doc();
    const server = new Y.Doc();
    const fake = fakeProvider(doc);
    const ack = trackServerAck(fake.asProvider, doc);
    doc.getText('content').insert(0, 'x');
    const wait = ack.whenConfirmed(60_000);
    await vi.advanceTimersByTimeAsync(0);
    const id = fake.requests().at(-1)!;
    const sentBefore = fake.sent.length;

    ack.dispose();
    expect(await wait).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
    expect(fake.provider.messageHandlers[0]).toBe(fake.original);

    serverTakes(server, doc);
    fake.deliver(acceptedFrame(id, server));
    doc.getText('content').insert(0, 'after dispose');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(ack.isConfirmed()).toBe(false);
    expect(fake.requests()).toHaveLength(1);
    expect(fake.sent.length).toBe(sentBefore + 1); // only the update frame of the later edit
  });
});
