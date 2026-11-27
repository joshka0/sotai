import type { WebsocketProvider } from 'y-websocket';
import { PrincipalWebsocketProvider } from '../app/PrincipalWebsocketProvider';
import type { Awareness } from 'y-protocols/awareness';
import * as Y from 'yjs';
import { attachOfflineSession } from '../app/collabOffline';
import { boardRoots, type BoardRoots } from './boardYdoc';

export const RESYNC_INTERVAL_MS = 10_000;

export interface BoardAnonUser {
  id?: string;
  name: string;
  username?: string;
  color: string;
  colorLight: string;
}

export interface BoardCollabSession extends BoardRoots {
  pageId: string;
  doc: Y.Doc;
  provider: WebsocketProvider;
  awareness: Awareness;
  user: BoardAnonUser;
  startedLocal?: boolean;
}

export interface BoardRoomOptions {
  pageId: string;
  collabUrl: string;
  params?: Record<string, string>;
  getIdentity: () => BoardAnonUser;
  getSpace: () => string | undefined;
  onReady: (session: BoardCollabSession) => void;
}

export function openBoardRoom({ pageId, collabUrl, params, getIdentity, getSpace, onReady }: BoardRoomOptions): () => void {
  const doc = new Y.Doc();
  const shared = Boolean(params?.share);

  // Share visitors do not persist a private copy; signed-in rooms wait for storage.
  const provider = new PrincipalWebsocketProvider(collabUrl, pageId, doc, {
    connect: shared,
    resyncInterval: RESYNC_INTERVAL_MS,
    params,
  });

  provider.awareness.setLocalStateField('user', getIdentity());

  const offline = shared ? null : attachOfflineSession({ pageId, kind: 'board', doc, provider, getSpace });
  let cancelled = false;

  const open = () => onReady({
    pageId,
    doc,
    provider,
    awareness: provider.awareness,
    get user() { return getIdentity(); },
    ...(offline?.startedLocal ? { startedLocal: true } : {}),
    ...boardRoots(doc),
  });

  if (offline) {
    void offline.ready.then(() => {
      if (!cancelled) open();
    });
  } else {
    open();
  }

  return () => {
    if (cancelled) return;
    cancelled = true;
    // Dispose while the provider still reports whether the local copy is retained.
    offline?.dispose();
    provider.awareness.setLocalStateField('cursor', null);
    provider.destroy();

    if (!offline) doc.destroy();
  };
}
