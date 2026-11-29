import { useEffect, useRef } from 'react';
import { throttledPointerPublisher } from './boardPresence';
import type { BoardCollabSession } from './boardRoom';

export function useBoardPointerPublisher(useCollab: boolean, session: BoardCollabSession | null) {
  /** Collab path only — throttles cursor broadcasts (CURSOR_SYNC_TIMEOUT); built/torn down alongside the session below. */
  const pointerPublisherRef = useRef<ReturnType<typeof throttledPointerPublisher> | null>(null);
  // Collab path: one throttled cursor publisher per live session (see
  // throttledPointerPublisher's own docblock for why a raw publish-per-
  // pointermove was part of the "everything jumps" symptom) — torn down and
  // rebuilt whenever the session itself changes, and cancelled on unmount so
  // no trailing call fires against a destroyed session.
  useEffect(() => {
    if (!useCollab || !session) {
      pointerPublisherRef.current = null;

      return;
    }

    const publisher = throttledPointerPublisher(session);
    pointerPublisherRef.current = publisher;

    return () => {
      publisher.cancel();
      pointerPublisherRef.current = null;
    };
  }, [useCollab, session]);

  return pointerPublisherRef;
}
