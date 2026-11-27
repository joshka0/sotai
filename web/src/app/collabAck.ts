/** Correlated socket checkpoints supply evidence to the EF01 acknowledgement kernel. */
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import type { WebsocketProvider } from 'y-websocket';
import * as Y from 'yjs';
import { COLLAB_CONTROL, COLLAB_READ_ONLY, readCollabControl, writeCollabControl } from '@shared/collabControl.pure';
import { emptyAck, oldestPending, transitionAck, vectorCovered, type AckEvent, type Clock, type Deletion } from './collabAck.pure';

/** y-websocket's top-level message type for the sync protocol. */
const MESSAGE_SYNC = 0;

/** Delay before a local edit triggers a numbered checkpoint. */
export const ACK_PROBE_DELAY_MS = 400;

export interface ServerAck {
  /** True when accepted checkpoints cover the local insertions and deletions. */
  isConfirmed(): boolean;
  refusal?(): typeof COLLAB_READ_ONLY | null;
  /**
   * Since when (ms epoch) the oldest edit the server has not confirmed has
   * been waiting; null when everything is confirmed. Unlike `isConfirmed()`,
   * this does not stay "unconfirmed" through steady typing — each confirmed
   * step moves it forward — so "waiting for N seconds" really means the
   * server is not taking what was typed N seconds ago.
   */
  pendingSince(): number | null;
  /** Called whenever `isConfirmed()` or `pendingSince()` may have changed. Returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
  /** Requests a checkpoint; refusal, abort, disposal or timeout resolves false. */
  whenConfirmed(timeoutMs: number, signal?: AbortSignal): Promise<boolean>;
  /** Request a checkpoint now (no-op until the socket has synced). */
  probe(): void;
  dispose(): void;
}

type SyncHandler = (
  encoder: encoding.Encoder,
  decoder: decoding.Decoder,
  provider: WebsocketProvider,
  emitSynced: boolean,
  messageType: number,
) => void;

interface ProviderInternals {
  messageHandlers?: SyncHandler[];
  ws?: { readyState: number; send(data: Uint8Array): void } | null;
  wsconnected?: boolean;
}

export function stateVectorCovered(local: Map<number, number>, remote: Map<number, number> | null): boolean {
  return vectorCovered(clocks(local), remote === null ? null : clocks(remote));
}

function clocks(vector: Map<number, number>): Clock[] {
  return [...vector].map(([client, clock]) => ({ client, clock }));
}

function deletions(update: Uint8Array): Deletion[] {
  return [...Y.decodeUpdate(update).ds.clients].flatMap(([client, ranges]) => ranges.map(range => ({ client, clock: range.clock, len: range.len })));
}

/** What the provider and the document report. The receiver decides what it means. */
export interface EvidenceSink {
  /** A change to the document that is not the server's: typed here, or from another tab. */
  local(event: { vector: Clock[]; deletions: Deletion[]; at: number }): void;
  /** The socket changed status. `generation` counts status changes; `snapshot` is the document at that moment. */
  status(connected: boolean, generation: number, snapshot: { vector: Clock[]; deletions: Deletion[]; at: number }): void;
  /** A matching accepted checkpoint covers these captured clocks. */
  frameVector(generation: number, vector: Clock[]): void;
  refused?(): void;
  /** A matching accepted checkpoint covers these captured deletion intervals. */
  frameDeletions(generation: number, deletions: Deletion[]): void;
}

export interface EvidenceWatch {
  /** Request a checkpoint now (no-op until the socket has synced). */
  probe(): void;
  dispose(): void;
}

export function snapshotOf(doc: Y.Doc): { vector: Clock[]; deletions: Deletion[]; at: number } {
  return {
    vector: clocks(Y.decodeStateVector(Y.encodeStateVector(doc))),
    deletions: deletions(Y.encodeStateAsUpdate(doc)),
    at: Date.now(),
  };
}

/** What the flush actor needs to know about one local update: the clocks it adds and the ranges it deletes. */
export function localEdit(update: Uint8Array): { vector: Clock[]; deletions: Deletion[]; at: number } {
  return {
    at: Date.now(),
    vector: Y.decodeUpdate(update).structs.filter(struct => !(struct instanceof Y.Skip)).map(struct => ({ client: struct.id.client, clock: struct.id.clock + struct.length })),
    deletions: deletions(update),
  };
}

/** The socket gate supplies evidence only for the snapshot of an accepted checkpoint. */
export function watchServerEvidence(provider: WebsocketProvider, doc: Y.Doc, sink: EvidenceSink): EvidenceWatch {
  const internals = provider as unknown as ProviderInternals;
  const handlers = internals.messageHandlers;
  const originalSync = handlers?.[MESSAGE_SYNC];
  const originalControl = handlers?.[COLLAB_CONTROL];
  let disposed = false;
  let refused = false;
  let receivingPeerFrame = false;
  let generation = 0;
  let sequence = 0;
  let nextId = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const inFlight = new Map<number, { snapshot: ReturnType<typeof snapshotOf>; sequence: number; generation: number; socket: ProviderInternals['ws'] }>();

  const probe = (fresh = true) => {
    const socket = internals.ws;
    if (disposed || !internals.wsconnected || !provider.synced || !socket || socket.readyState !== 1) return;
    if (!fresh && [...inFlight.values()].some(sent => sent.sequence === sequence)) return;
    if (nextId === Number.MAX_SAFE_INTEGER) return;
    const id = ++nextId;
    const sent = { snapshot: snapshotOf(doc), sequence, generation, socket };
    try {
      socket.send(writeCollabControl({ kind: 'checkpoint', id }));
      inFlight.set(id, sent);
    } catch { /* A closing socket supplies no evidence. */ }
  };
  const scheduleProbe = () => {
    if (disposed || timer) return;
    timer = setTimeout(() => { timer = undefined; probe(false); }, ACK_PROBE_DELAY_MS);
  };
  const handle: SyncHandler = (_encoder, decoder, _provider, emitSynced) => {
    if (disposed || !emitSynced || !internals.wsconnected || internals.ws?.readyState !== 1) return;
    const frame = readCollabControl(decoder);
    if (!frame || frame.kind === 'checkpoint') return;
    const sent = inFlight.get(frame.id);
    if (frame.kind === 'refused') {
      if (frame.id !== 0 && !sent) return;
      refused = true;
      inFlight.clear();
      sink.refused?.();
      return;
    }
    if (refused || !sent || sent.generation !== generation || sent.socket !== internals.ws) return;
    try {
      const vector = Y.decodeStateVector(frame.vector);
      const check = decoding.createDecoder(frame.vector);
      const count = decoding.readVarUint(check);
      for (let i = 0; i < count; i++) {
        if (!Number.isSafeInteger(decoding.readVarUint(check)) || !Number.isSafeInteger(decoding.readVarUint(check))) return;
      }
      if (check.pos !== check.arr.length || !vectorCovered(sent.snapshot.vector, clocks(vector))) return;
      for (const [id, old] of inFlight) if (old.sequence <= sent.sequence) inFlight.delete(id);
      // The barrier covers only what preceded its request. Later edits stay pending.
      sink.frameVector(generation, sent.snapshot.vector);
      sink.frameDeletions(generation, sent.snapshot.deletions);
    } catch { /* Malformed acceptance has no authority. */ }
  };
  if (handlers) {
    handlers[COLLAB_CONTROL] = handle;
    if (originalSync) handlers[MESSAGE_SYNC] = (encoder, decoder, prov, emitSynced, messageType) => {
      const previous = receivingPeerFrame;
      receivingPeerFrame = !emitSynced;
      try { originalSync(encoder, decoder, prov, emitSynced, messageType); }
      finally { receivingPeerFrame = previous; }
    };
  }
  const onUpdate = (update: Uint8Array, origin: unknown) => {
    if (origin === provider && !receivingPeerFrame) return;
    sequence += 1;
    sink.local(localEdit(update));
    scheduleProbe();
  };
  const onStatus = ({ status }: { status: string }) => {
    generation += 1;
    inFlight.clear();
    if (status === 'connected') refused = false;
    sink.status(status === 'connected', generation, snapshotOf(doc));
  };
  const onSync = (synced: boolean) => { if (synced) scheduleProbe(); };
  doc.on('update', onUpdate);
  provider.on('status', onStatus);
  provider.on('sync', onSync);
  return {
    probe: () => probe(),
    dispose() {
      if (disposed) return;
      disposed = true;
      if (timer) clearTimeout(timer);
      inFlight.clear();
      doc.off('update', onUpdate);
      provider.off('sync', onSync);
      provider.off('status', onStatus);
      if (handlers) {
        if (originalSync) handlers[MESSAGE_SYNC] = originalSync;
        if (handlers[COLLAB_CONTROL] === handle) {
          if (originalControl) handlers[COLLAB_CONTROL] = originalControl;
          else delete handlers[COLLAB_CONTROL];
        }
      }
    },
  };
}

export function trackServerAck(provider: WebsocketProvider, doc: Y.Doc): ServerAck {
  const listeners = new Set<() => void>();
  const waits = new Set<(value: boolean) => void>();
  let disposed = false;
  let refused = false;
  let state = transitionAck(emptyAck, { type: 'local', ...snapshotOf(doc) });

  const notify = () => {
    // Runs inside the doc's own 'update' event: an exception here would escape
    // the transaction that produced it — the editor's sync plugin among them
    // (see editor/collab-sync.ts). Never let one through.
    for (const listener of [...listeners]) {
      try {
        listener();
      } catch (error) {
        // eslint-disable-next-line no-console
        console.error('[collab] ack listener failed:', error);
      }
    }
  };

  const apply = (event: AckEvent) => {
    const previous = state;
    state = transitionAck(state, event);
    if (state.phase !== previous.phase || oldestPending(state) !== oldestPending(previous)) notify();
  };

  const watch = watchServerEvidence(provider, doc, {
    refused() {
      refused = true;
      notify();
      if (state.phase !== 'confirmed') for (const finish of [...waits]) finish(false);
    },
    local: event => apply({ type: 'local', ...event }),
    status(connected, _generation, snapshot) {
      if (connected) { refused = false; notify(); return; }
      const previous = state;
      state = transitionAck(emptyAck, { type: 'local', ...snapshot });
      if (previous.phase !== state.phase || oldestPending(previous) !== oldestPending(state)) notify();
    },
    frameVector: (_generation, vector) => apply({ type: 'server-vector', vector }),
    frameDeletions: (_generation, remoteDeletes) => apply({ type: 'server-deletions', deletions: remoteDeletes }),
  });

  return {
    isConfirmed: () => state.phase === 'confirmed',
    refusal: () => refused ? COLLAB_READ_ONLY : null,
    pendingSince: () => (state.phase === 'confirmed' ? null : (oldestPending(state) ?? Date.now())),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    whenConfirmed(timeoutMs, signal) {
      if (disposed || signal?.aborted) return Promise.resolve(false);
      if (state.phase === 'confirmed') return Promise.resolve(true);
      watch.probe();
      if (refused) return Promise.resolve(false);
      return new Promise((resolve) => {
        const finish = (value: boolean) => {
          if (!waits.delete(finish)) return;
          clearTimeout(timer);
          listeners.delete(listener);
          signal?.removeEventListener('abort', abort);
          resolve(value);
        };
        const listener = () => { if (state.phase === 'confirmed') finish(true); };
        const abort = () => finish(false);
        const timer = setTimeout(() => finish(false), timeoutMs);
        waits.add(finish);
        listeners.add(listener);
        signal?.addEventListener('abort', abort, { once: true });
      });
    },
    probe: watch.probe,
    dispose() {
      if (disposed) return;
      disposed = true;
      apply({ type: 'dispose' });
      watch.dispose();
      for (const finish of [...waits]) finish(false);
      listeners.clear();
    },
  };
}
