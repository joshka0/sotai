import { emptyAck, transitionAck, type AckState, type Clock, type Deletion } from '../collabAck.pure';

/**
 * Decisions of the flush actor: the single owner of one offline copy while the
 * sync engine flushes it. Every input is a message, and one fiber applies the
 * messages in order (flushActor.ts). `stepFlush` is the only place that decides
 * when the copy is written, cleared, or marked clean.
 *
 * Why it cannot lose an edit during the clear: the shell does not take the next
 * message while a storage effect runs. A local edit that arrives meanwhile
 * waits in the mailbox. When it is applied, `owed` is set, and the next
 * effect rewrites the copy before anything else happens.
 */

export interface LocalSnapshot {
  readonly vector: readonly Clock[];
  readonly deletions: readonly Deletion[];
  readonly at: number;
}

export interface FlushState {
  readonly ack: AckState;
  readonly connected: boolean;
  /** Counts socket status changes. A frame is evidence only for the generation it was read on. */
  readonly generation: number;
  /** The first sync and the settle delay are done: the server may now confirm. */
  readonly settled: boolean;
  readonly aborted: boolean;
  /** No further clear may start: timeout, storage failure, or mailbox overflow. */
  readonly gaveUp: boolean;
  /** A storage effect failed. The shell reports this after the actor stops. */
  readonly failed: boolean;
  readonly closed: boolean;
  /** Whether the offline copy of the document exists on disk. */
  readonly copy: 'present' | 'absent';
  /** Whether the unsynced-documents list names this document. */
  readonly dirty: boolean;
  /** The document holds edits the disk copy has not been asked to store. */
  readonly owed: boolean;
  /** The storage effect that is running, if any. */
  readonly busy: 'none' | 'clear' | 'write' | 'clean';
}

export type FlushMessage =
  | { readonly type: 'local'; readonly vector: readonly Clock[]; readonly deletions: readonly Deletion[]; readonly at: number }
  | { readonly type: 'status'; readonly connected: boolean; readonly generation: number; readonly snapshot: LocalSnapshot }
  | { readonly type: 'frame-vector'; readonly generation: number; readonly vector: readonly Clock[] }
  | { readonly type: 'frame-deletions'; readonly generation: number; readonly deletions: readonly Deletion[] }
  | { readonly type: 'settled' }
  | { readonly type: 'abort' }
  | { readonly type: 'give-up' }
  | { readonly type: 'overflow' }
  | { readonly type: 'close' }
  /** The mailbox is empty and no effect runs. Only now may the unsynced record be removed. */
  | { readonly type: 'idle' }
  | { readonly type: 'clear-done' }
  | { readonly type: 'clear-failed' }
  | { readonly type: 'write-done' }
  | { readonly type: 'write-failed' }
  | { readonly type: 'clean-done' }
  | { readonly type: 'clean-failed' };

export type FlushEffect =
  | { readonly type: 'probe' }
  | { readonly type: 'clear-copy' }
  /** Store the whole document in a fresh copy and list the document as unsynced. */
  | { readonly type: 'write-copy' }
  | { readonly type: 'mark-clean' };

export type FlushStep = readonly [FlushState, readonly FlushEffect[]];

export function initialFlushState(snapshot: LocalSnapshot): FlushState {
  return {
    ack: transitionAck(emptyAck, { type: 'local', vector: snapshot.vector, deletions: snapshot.deletions, at: snapshot.at }),
    connected: false, generation: 0, settled: false, aborted: false, gaveUp: false, failed: false, closed: false,
    copy: 'present', dirty: true, owed: false, busy: 'none',
  };
}

/**
 * The state of a session that closes while the server holds everything its copy holds (the server
 * confirmed it, or the session changed nothing). The socket is up as far as the actor is concerned:
 * the shell sends `settled` and the actor clears the copy. A `local` message turns the acknowledgement
 * to pending, and nothing can confirm it again: the provider is destroyed right after the session closes.
 */
export function closingFlushState(dirty: boolean): FlushState {
  return {
    ack: emptyAck, connected: true, generation: 0, settled: false, aborted: false, gaveUp: false, failed: false, closed: false,
    copy: 'present', dirty, owed: false, busy: 'none',
  };
}

/** A closing session is done when nothing runs, nothing is owed, and no later step can change the disk: the copy is cleaned, a storage effect failed, or an edit made the acknowledgement pending for good. */
export function isClosingDone(state: FlushState): boolean {
  return state.busy === 'none' && !state.owed && (isCleaned(state) || state.failed || state.ack.phase !== 'confirmed');
}

/** The flush is over when the actor is closed and nothing runs. After a storage failure nothing more is written, so an owed edit does not hold it open. */
export function isFinished(state: FlushState): boolean {
  return state.closed && state.busy === 'none' && (!state.owed || state.failed);
}

/** True when the copy is gone and the document is off the unsynced list. */
export function isCleaned(state: FlushState): boolean {
  return state.copy === 'absent' && !state.dirty;
}

function absorb(state: FlushState, message: FlushMessage): FlushState {
  switch (message.type) {
    case 'local':
      return { ...state, owed: true, ack: transitionAck(state.ack, { type: 'local', vector: message.vector, deletions: message.deletions, at: message.at }) };
    case 'status':
      return {
        ...state, connected: message.connected, generation: message.generation,
        ack: message.connected ? state.ack
          : transitionAck(emptyAck, { type: 'local', vector: message.snapshot.vector, deletions: message.snapshot.deletions, at: message.snapshot.at }),
      };
    case 'frame-vector':
      return state.connected && message.generation === state.generation
        ? { ...state, ack: transitionAck(state.ack, { type: 'server-vector', vector: message.vector }) } : state;
    case 'frame-deletions':
      return state.connected && message.generation === state.generation
        ? { ...state, ack: transitionAck(state.ack, { type: 'server-deletions', deletions: message.deletions }) } : state;
    case 'settled': return { ...state, settled: true };
    case 'abort': return { ...state, aborted: true };
    case 'give-up': return { ...state, gaveUp: true };
    case 'overflow': return { ...state, gaveUp: true, owed: true };
    case 'close': return { ...state, closed: true };
    case 'idle': return state;
    case 'clear-done': return state.busy === 'clear' ? { ...state, busy: 'none', copy: 'absent' } : state;
    case 'clear-failed': return state.busy === 'clear' ? { ...state, busy: 'none', gaveUp: true, failed: true } : state;
    case 'write-done': return state.busy === 'write' ? { ...state, busy: 'none', copy: 'present', dirty: true } : state;
    case 'write-failed': return state.busy === 'write' ? { ...state, busy: 'none', gaveUp: true, failed: true } : state;
    case 'clean-done': return state.busy === 'clean' ? { ...state, busy: 'none', dirty: false } : state;
    case 'clean-failed': return state.busy === 'clean' ? { ...state, busy: 'none', gaveUp: true, failed: true } : state;
  }
}

/**
 * Starts at most one storage effect, and only while none runs. Edits owed to the copy come first.
 * The record leaves the unsynced list only on `idle`: a message still in the mailbox may be an edit
 * that must be written before the page is unlisted.
 */
function schedule(state: FlushState, message: FlushMessage): FlushStep {
  if (state.busy !== 'none') return [state, []];

  if (state.owed && !state.failed) return [{ ...state, busy: 'write', owed: false }, [{ type: 'write-copy' }]];
  const mayClear = !state.gaveUp && !state.aborted && state.settled && state.connected && state.ack.phase === 'confirmed' && state.copy === 'present';

  if (mayClear) return [{ ...state, busy: 'clear' }, [{ type: 'clear-copy' }]];

  if (message.type === 'idle' && state.copy === 'absent' && state.dirty && !state.failed) return [{ ...state, busy: 'clean' }, [{ type: 'mark-clean' }]];

  return [state, []];
}

export function stepFlush(state: FlushState, message: FlushMessage): FlushStep {
  const absorbed = absorb(state, message);
  const [next, storage] = schedule(absorbed, message);
  const probe = message.type === 'settled' && absorbed.connected && absorbed.ack.phase !== 'confirmed';

  return [next, probe ? [{ type: 'probe' }, ...storage] : storage];
}
