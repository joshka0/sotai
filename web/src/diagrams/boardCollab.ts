import { isPrincipalRetired } from '../app/expectedPrincipal';
import { PrincipalWebsocketProvider } from '../app/PrincipalWebsocketProvider';
/**
 * DEV-PLAN Round 29 (DIAGRAMS) — the React binding for a board's collab room.
 *
 * Shape mirrors web/src/editor/collab.ts and web/src/tables/collab/useTableCollab.ts
 * (one Y.Doc per page, one WebsocketProvider at the SAME `/collab` endpoint,
 * the SAME room name — pageId — and the SAME stored anonymous identity), so
 * a person is the same name/colour whether they meet a collaborator in a
 * document, a table or a board.
 *
 * `web/src/editor/**` cannot be imported from here (DEV-PLAN: editor already
 * imports diagrams/, and the reverse edge would be a cycle) — `anonUser()`
 * below is therefore a deliberate duplicate of editor/collab.ts's function,
 * reading the SAME `sotai.editor.identity` localStorage key so the name
 * still matches across zones despite the two copies. app/collabIdentity.ts
 * (the signed-in-user identity resolver, fix/collab-identity) is fine to
 * import though: app/auth/AuthProvider.tsx's own import chain never reaches
 * editor/ or diagrams/, so pulling from app/ doesn't reintroduce the cycle
 * this docblock warns about — only editor/** itself is off-limits.
 *
 * Hooks here take primitives (a session, an Awareness) rather than hiding
 * everything behind one opaque object, so the pure reconciliation logic in
 * ./boardYdoc stays trivially testable and BoardCanvas.tsx only has to reach
 * into exactly the pieces it needs.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { resolveAuthedIdentity, useOptionalSessionUser } from '../app/collabIdentity';
import { openBoardRoom, type BoardAnonUser, type BoardCollabSession } from './boardRoom';
import { BOARD_PALETTE as PALETTE } from './boardPalette';
import { readBoardPeers, type BoardPeer } from './boardPresence';

const ADJECTIVES = [
  'Amber', 'Brisk', 'Calm', 'Copper', 'Dusty', 'Eager', 'Fleet', 'Gentle',
  'Hazel', 'Ivory', 'Jolly', 'Keen', 'Lucid', 'Mellow', 'Noble', 'Olive',
  'Placid', 'Quiet', 'Rapid', 'Sable', 'Tidy', 'Umber', 'Vivid', 'Warm',
];

const ANIMALS = [
  'Otter', 'Falcon', 'Heron', 'Marten', 'Ibex', 'Lynx', 'Puffin', 'Tapir',
  'Quokka', 'Badger', 'Kestrel', 'Narwhal', 'Osprey', 'Panda', 'Raven', 'Shrew',
];

/** Byte-for-byte the same key editor/collab.ts reads/writes — see this module's docblock. */
const IDENTITY_KEY = 'sotai.editor.identity';

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

/**
 * Duplicate of editor/collab.ts's anonUser() — see the module docblock for
 * why this can't just be imported. Only for the anonymous case (a
 * share-link guest — see SharedPageView); a signed-in user gets their real
 * identity from app/collabIdentity.ts's resolveAuthedIdentity instead, used
 * by useBoardCollabSession below.
 */
export function anonUser(): BoardAnonUser {
  try {
    const stored = localStorage.getItem(IDENTITY_KEY);

    if (stored) {
      const parsed = JSON.parse(stored) as Partial<BoardAnonUser>;

      if (parsed.name && parsed.color && parsed.colorLight) return parsed as BoardAnonUser;
    }
  } catch {
    /* corrupted or unavailable storage — fall through and mint a new identity */
  }

  const color = pick(PALETTE);
  const user: BoardAnonUser = { name: `${pick(ADJECTIVES)} ${pick(ANIMALS)}`, color, colorLight: `${color}33` };

  try {
    localStorage.setItem(IDENTITY_KEY, JSON.stringify(user));
  } catch {
    /* private mode — an ephemeral identity is fine */
  }

  return user;
}

/**
 * Opens a collab session for `pageId` and tears it down completely when the
 * page changes or the component unmounts. An empty page ID does not open a
 * room. Share-link visitors join with the token and do not persist a local copy.
 *
 * Offline mode (app/collabOffline.ts): a signed-in session keeps its Y.Doc on
 * disk while it is open and opens its socket only after that copy has been
 * loaded, so the session is handed out a moment after the provider is created
 * — never before the doc holds everything it will start with (BoardCanvas
 * builds its one initial scene from it). A board created offline gets a
 * session whose socket stays closed until the server has the board.
 */
export function useBoardCollabSession(
  pageId: string,
  collabUrl: string,
  /**
   * Query params for the socket — `{ share: token }` for a public share link.
   * server/collab.ts already admits a share token on `/collab` (editor for an
   * edit link, viewer otherwise); documents and tables have used it for a
   * while, boards didn't pass one and so never joined the room at all.
   */
  params?: Record<string, string>,
  /**
   * The board's space — only what an edit made while disconnected is filed
   * under in the unsynced-pages list. It typically arrives AFTER the session
   * opens (BoardCanvas learns it from the page metadata), so it is read
   * lazily and never rebuilds the session; without it such edits are not listed.
   */
  space?: string,
): BoardCollabSession | null {
  const [session, setSession] = useState<BoardCollabSession | null>(null);
  const authUser = useOptionalSessionUser();

  const identity = useMemo(() => authUser ? resolveAuthedIdentity(authUser, PALETTE) : anonUser(),
    [authUser?.id, authUser?.name, authUser?.username]);

  const identityRef = useRef(identity);
  identityRef.current = identity;
  const spaceRef = useRef(space);
  useEffect(() => {
    spaceRef.current = space;
  }, [space]);

  useEffect(() => {
    if (authUser === undefined || isPrincipalRetired()) return;

    if (!pageId) {
      setSession(null);

      return;
    }

    const close = openBoardRoom({
      pageId,
      collabUrl,
      params,
      getIdentity: () => identityRef.current,
      getSpace: () => spaceRef.current,
      onReady: setSession,
    });

    return () => {
      setSession(null);
      close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- params are serialized into the key
  }, [pageId, collabUrl, params?.share, authUser === undefined]);

  useEffect(() => {
    session?.provider.awareness.setLocalStateField('user', identity);
  }, [session, identity]);

  return session;
}

export type BoardConnectionStatus = 'connecting' | 'connected' | 'offline';

/**
 * Connection state for the indicator, driven by the provider's own events —
 * same three states/events as editor/collab.ts's useConnectionStatus. A board
 * created offline needs no special case: its provider is deliberately left
 * disconnected, which reads as 'offline' until the server has the board.
 */
export function useBoardConnectionStatus(session: BoardCollabSession | null): BoardConnectionStatus {
  const [status, setStatus] = useState<BoardConnectionStatus>('connecting');

  useEffect(() => {
    if (!session) {
      setStatus('connecting');

      return;
    }

    const provider = session.provider;

    const apply = (value: 'connected' | 'disconnected' | 'connecting') =>
      setStatus(value === 'disconnected' ? 'offline' : value);

    apply(provider.wsconnected ? 'connected' : provider.wsconnecting ? 'connecting' : 'disconnected');
    const onStatus = ({ status: next }: { status: 'connected' | 'disconnected' | 'connecting' }) => apply(next);
    provider.on('status', onStatus);

    return () => provider.off('status', onStatus);
  }, [session]);

  return status;
}

/**
 * Whether the first sync with the server has completed. BoardCanvas.tsx gates
 * building `initialData` on this — reading the elements/board/files maps
 * before this fires would either show a stale empty room or, worse, treat a
 * genuinely-not-yet-arrived scene as "this board is new".
 *
 * A board created offline counts as synced from the moment its session opens
 * — the session is only handed out once the board's content has been loaded
 * from disk, and there is no server to wait for — and stays so after the
 * socket connects.
 */
export function useBoardSynced(session: BoardCollabSession | null): boolean {
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    if (!session) {
      setSynced(false);

      return;
    }

    const local = session.startedLocal === true;
    setSynced(local || session.provider.synced);
    const onSync = (value: boolean) => setSynced(local || value);
    session.provider.on('sync', onSync);

    return () => session.provider.off('sync', onSync);
  }, [session]);

  return synced;
}

/**
 * Everyone else currently in the room, with their last-known pointer
 * position. Defensive on malformed/partial awareness records for the same
 * reason tables/collab/awareness.ts's peersByCell is — a peer on an older
 * build or mid-reconnect can legitimately publish a half-written state.
 */
export function useBoardPeers(session: BoardCollabSession | null): BoardPeer[] {
  const [peers, setPeers] = useState<BoardPeer[]>([]);

  useEffect(() => {
    if (!session) {
      setPeers([]);

      return;
    }

    const { awareness } = session;

    const update = () => {
      setPeers(readBoardPeers(awareness));
    };

    update();
    awareness.on('change', update);

    return () => awareness.off('change', update);
  }, [session]);

  return peers;
}
