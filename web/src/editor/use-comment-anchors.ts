import { useEffect, useRef } from 'react';
import type { CollabSession } from './collab';
import { debounce } from './debounce';
import { resolveAnchors, type PageEditorComments } from './comment-anchors';

/** Where a thread points to is not worth a render per letter. */
const RESOLVE_DEBOUNCE_MS = 250;

/**
 * Tells `comments.onResolved` where each comment thread points to now (null: the
 * thread is detached). Resolved against the live Y.Text on every change, in
 * every mode (reading mode has no CodeMirror view), and reported only when an
 * answer changed.
 */
export function useReportedCommentAnchors(session: CollabSession | null, comments: PageEditorComments | undefined, synced: boolean): void {
  const threads = comments?.threads;
  const onResolved = useRef(comments?.onResolved);
  onResolved.current = comments?.onResolved;
  useEffect(() => {
    // Not before the page text arrived: an empty Y.Text would report every thread as detached.
    if (!session || !threads || !synced) return;
    let last = '';

    const report = () => {
      const resolved = resolveAnchors(session.ytext, threads);
      const key = JSON.stringify([...resolved]);

      if (key === last) return;
      last = key;
      onResolved.current?.(resolved);
    };

    const push = debounce(report, RESOLVE_DEBOUNCE_MS);
    report();
    session.ytext.observe(push);

    return () => {
      session.ytext.unobserve(push);
      push.cancel();
    };
  }, [session, threads, synced]);
}
