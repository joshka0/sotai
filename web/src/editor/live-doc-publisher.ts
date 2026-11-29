import { useEffect } from 'react';
import { clearLiveDocText, publishLiveDocText } from '../app/liveDocText';
import { captureSessionRevision, isCurrentSessionRevision } from '../app/fk/session/unauthorized';
import { debounce } from './debounce';
import type { CollabSession } from './collab';

/** A moment, so that the outline is not rebuilt on every letter but does not lag noticeably either. */
const OUTLINE_SYNC_DEBOUNCE_MS = 400;

export function useLiveDocPublisher(pageId: string, session: CollabSession | null): void {
  // Panels that SUMMARISE the page (the outline and its Notes list) read the
  // live document through app/liveDocText.ts instead of the server's last
  // snapshot — otherwise a heading typed in Live edit doesn't show up there
  // until a refetch (owner, 11.09). Published from an effect on a debounce,
  // never through this component's own state: a re-render per keystroke would
  // drag the whole CodeMirror host with it, and there is nothing here that
  // needs to re-render at all.
  useEffect(() => {
    if (!session) return;
    const owner = Symbol('live document');
    const revision = captureSessionRevision();

    const push = debounce(() => {
      if (isCurrentSessionRevision(revision)) publishLiveDocText(pageId, session.ytext.toString(), owner);
    }, OUTLINE_SYNC_DEBOUNCE_MS);

    push();
    session.ytext.observe(push);

    return () => {
      session.ytext.unobserve(push);
      push.cancel();
      clearLiveDocText(pageId, owner);
    };
  }, [session, pageId]);
}
