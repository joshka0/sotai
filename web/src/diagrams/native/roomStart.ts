import { assignedPage, onLocalPageSynced } from '../../app/offline/events';
import { getLocalPage, subscribeLocalPages } from '../../app/offline/localPages';

const HANDOFF_WAIT_MS = 30_000;

export function createBoardRoomStart(options: {
  pageId: string;
  space: string;
  signal: AbortSignal;
  stopped: () => boolean;
  handoff: (id: string) => void;
  startRoom: (id: string) => void;
  fail: () => void;
}) {
  let stopHandoff = () => {};

  let stopPendingStart = () => {};

  let handoffTimer: ReturnType<typeof setTimeout> | null = null;

  return {
    close() {
      stopHandoff();
      stopPendingStart();

      if (handoffTimer !== null) clearTimeout(handoffTimer);
    },
    open() {
      stopHandoff = onLocalPageSynced(options.pageId, (meta, eventSignal) => {
        if (options.stopped() || options.signal.aborted || eventSignal?.aborted) return;

        if (meta.space !== options.space) {
          options.fail();

          return;
        }

        options.handoff(meta.id);
      });
      const assigned = assignedPage(options.pageId);

      if (!assigned) options.startRoom(options.pageId);
      else if (assigned.space !== options.space) options.fail();
      else {
        options.handoff(assigned.id);

        const startAfterHandoff = () => {
          if (options.stopped() || options.signal.aborted) return;
          const local = getLocalPage(options.pageId);

          if (local) {
            if (local.state === 'failed') options.fail();

            return;
          }

          stopPendingStart();

          if (handoffTimer !== null) {
            clearTimeout(handoffTimer);
            handoffTimer = null;
          }

          const current = assignedPage(options.pageId);

          if (current && current.space === options.space) options.startRoom(current.id);
          else options.fail();
        };

        stopPendingStart = subscribeLocalPages(startAfterHandoff);
        handoffTimer = setTimeout(options.fail, HANDOFF_WAIT_MS);
        startAfterHandoff();
      }
    },
  };
}
