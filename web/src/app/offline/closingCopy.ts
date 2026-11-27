import type * as Y from 'yjs';
import { localEdit } from '../collabAck';
import { startFlushActor, type FlushActor } from './flushActor';
import { closingFlushState, isClosingDone } from './flushActor.pure';

/** The disk operations of one closing copy. Each rejects when the disk operation fails. */
export interface ClosingStorage {
  /** Delete the copy and close its handle. */
  clear(): Promise<void>;
  /** Store the whole document in a fresh copy and list the document as unsynced. */
  write(): Promise<void>;
  /** Remove the document from the unsynced list. */
  markClean(): Promise<void>;
  /** Close a copy that `write` reopened. Runs after the actor ended, also after a failure. */
  release(): Promise<void>;
}

export interface ClosingCopyOptions {
  doc: Y.Doc;
  /** Whether an update with this origin is the user's (typing, undo, a repair), not the server's or the disk's. */
  isLocalEdit: (origin: unknown) => boolean;
  /** Whether the unsynced list may name the document: it does when the session closed with it listed, or when the list is not read yet. */
  dirty: boolean;
  storage: ClosingStorage;
}

export interface ClosingCopy {
  readonly actor: FlushActor;
  /** Settles after the actor ended and the storage was released. Rejects with the first storage error. */
  readonly done: Promise<void>;
}

/**
 * Clears the offline copy of a session that just closed, through the flush actor (flushActor.pure.ts).
 * The document is still alive while the disk operations run, and an edit may still reach it: the board
 * flushes its throttled writer in the cleanup that follows the room's. Each such edit is a message to
 * the actor, so the clear runs to its end and the copy is written again before the page is unlisted.
 * The listener stays until the actor ended.
 */
export function startClosingCopy({ doc, isLocalEdit, dirty, storage }: ClosingCopyOptions): ClosingCopy {
  const started: { actor?: FlushActor } = {};
  let closeSent = false;

  const running = startFlushActor(
    closingFlushState(dirty),
    { clearCopy: storage.clear, writeCopy: storage.write, markClean: storage.markClean, probe: () => undefined },
    (state) => {
      if (closeSent || !isClosingDone(state)) return;
      closeSent = true;
      started.actor?.send({ type: 'close' });
    },
  );

  started.actor = running;

  const onUpdate = (update: Uint8Array, origin: unknown): void => {
    if (isLocalEdit(origin)) running.send({ type: 'local', ...localEdit(update) });
  };

  doc.on('update', onUpdate);
  running.send({ type: 'settled' });

  const done = (async () => {
    try { await running.finished; }
    finally {
      doc.off('update', onUpdate);

      try { await running.stop(); }
      finally { await storage.release(); }
    }
  })();

  return { actor: running, done: done.then(() => undefined) };
}
