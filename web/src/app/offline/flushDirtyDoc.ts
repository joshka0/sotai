import { WebsocketProvider } from 'y-websocket';
import { PrincipalWebsocketProvider } from '../PrincipalWebsocketProvider';
import * as Y from 'yjs';
import { snapshotOf, watchServerEvidence, type EvidenceWatch } from '../collabAck';
import { markDocClean, markDocDirty, markDocRefused, type DirtyDoc } from './dirtyDocs';
import { startFlushActor, type FlushActor } from './flushActor';
import { initialFlushState, isCleaned } from './flushActor.pure';
import { requireRecordOwner } from './ownership';
import { persistYDoc } from './ydocPersistence';

/** How long a headless flush waits for the room's first sync before giving up for this run. */
export const FLUSH_SYNC_TIMEOUT_MS = 15_000;

/** After the first sync: y-websocket has queued our missing updates on the open socket; this is the time they get to leave. */
const FLUSH_SETTLE_MS = 1_500;

export function collabUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/collab`;
}

export function waitForSync(provider: WebsocketProvider, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);

  return new Promise((resolve) => {
    const finish = (value: boolean) => {
      clearTimeout(timer);
      provider.off('sync', onSync);
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };

    const onSync = (value: boolean) => { if (value) finish(true); };

    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(false), FLUSH_SYNC_TIMEOUT_MS);
    provider.on('sync', onSync);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export function waitForSettle(signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);

  return new Promise((resolve) => {
    const finish = (value: boolean) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };

    const onAbort = () => finish(false);
    const timer = setTimeout(() => finish(true), FLUSH_SETTLE_MS);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Load the local copy, connect, wait for the merge, and delete the local copy once the server has it.
 * The flush actor owns the copy from the moment it is loaded: every edit, server frame, and storage
 * result is a message, so an edit that lands while the copy is being deleted is stored again
 * (flushActor.pure.ts). `false` = not this time.
 */
export async function flushDirtyDoc(signal: AbortSignal, dirty: DirtyDoc): Promise<boolean> {
  const { pageId } = dirty;
  const ownerId = requireRecordOwner(dirty);
  const doc = new Y.Doc();
  let persistence = persistYDoc(pageId, doc, ownerId);
  let copyOpen = true;
  // True once a clear ended. A copy that is present again then holds an edit the clear would have lost.
  let cleared = false;
  let provider: WebsocketProvider | undefined;
  let watch: EvidenceWatch | undefined;
  let actor: FlushActor | undefined;
  const sendAbort = () => actor?.send({ type: 'abort' });
  let refusalWrite: Promise<void> | undefined;
  let wake = () => {};

  const woken = new Promise<void>((resolve) => { wake = resolve; });

  try {
    await persistence.whenLoaded;

    if (signal.aborted) return false;
    provider = new PrincipalWebsocketProvider(collabUrl(), pageId, doc, { connect: false });

    const mailbox = startFlushActor(initialFlushState(snapshotOf(doc)), {
      clearCopy: async () => { await persistence.clear(); copyOpen = false; cleared = true; },
      writeCopy: async () => {
        if (!copyOpen) {
          persistence = persistYDoc(pageId, doc, ownerId);
          copyOpen = true;
          await persistence.whenLoaded;
        }

        await persistence.flush();
        await markDocDirty(pageId, dirty.kind, dirty.space, ownerId);
      },
      markClean: () => markDocClean(pageId, ownerId),
      probe: () => watch?.probe(),
    }, (state) => {
      // An edit that landed during the clear is stored again: this round ends there and the page stays listed.
      // The next run confirms it with the server and clears again.
      const restored = cleared && state.copy === 'present' && state.busy === 'none';

      if (isCleaned(state) || state.failed || restored || ((state.gaveUp || state.aborted) && state.busy === 'none')) wake();
    });

    actor = mailbox;
    watch = watchServerEvidence(provider, doc, {
      refused() {
        mailbox.send({ type: 'abort' });
        refusalWrite ??= markDocRefused(pageId, dirty.kind, dirty.space, ownerId);
        refusalWrite.catch(() => undefined);
      },
      local: event => mailbox.send({ type: 'local', ...event }),
      status: (connected, generation, snapshot) => mailbox.send({ type: 'status', connected, generation, snapshot }),
      frameVector: (generation, vector) => mailbox.send({ type: 'frame-vector', generation, vector }),
      frameDeletions: (generation, deletions) => mailbox.send({ type: 'frame-deletions', generation, deletions }),
    });
    signal.addEventListener('abort', sendAbort, { once: true });

    if (signal.aborted) sendAbort();
    const synced = waitForSync(provider, signal);
    provider.connect();

    if ((await synced) && (await waitForSettle(signal))) {
      // Only accepted checkpoint evidence reaches the actor. Refusal aborts cleanup.
      // The actor still serializes all copy writes, clears, and dirty-record removal.
      mailbox.send({ type: 'settled' });
      const timer = setTimeout(() => mailbox.send({ type: 'give-up' }), FLUSH_SYNC_TIMEOUT_MS);

      try { await woken; } finally { clearTimeout(timer); }
    }

    // Stop listening first, then let the actor apply what is already in its mailbox.
    watch.dispose();
    mailbox.send({ type: 'close' });
    const final = await mailbox.finished;
    await refusalWrite;

    return isCleaned(final);
  } finally {
    signal.removeEventListener('abort', sendAbort);

    try {
      watch?.dispose();
      actor?.send({ type: 'close' });
      await actor?.finished.catch(() => undefined);
      await refusalWrite;
    } finally {
      try { await actor?.stop(); }
      finally {
        try { provider?.destroy(); }
        finally {
          try { if (copyOpen) await persistence.destroy(); }
          finally { doc.destroy(); }
        }
      }
    }
  }
}
