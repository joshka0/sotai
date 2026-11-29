/**
 * Who may hear about a page over the `/events` socket — the one ACL filter the
 * page-scoped frames share (the shared page timer, server/pageTimerRoutes.ts;
 * "the properties of this page changed", server/propertiesSignal.ts).
 *
 * First the cheap question, for every open session at once: may this session
 * read the SPACE (one query, authStore.sessionsThatCanReadSpace — a valid
 * session of a member, or anybody for an instance-visible space, never a
 * disabled user). Then, for a page, the page's own access list for each of
 * those (session.effectivePageRole: page restrictions, `.agent/**`). A reader
 * who cannot open a restricted page never learns that anything happened to it.
 */
import * as authStore from '../auth/store.js';
import * as session from '../auth/session.js';
import { query } from '../db/pool.js';
import type { PageIndexEntry } from '../storage.js';
import * as notificationSocket from './socket.js';

/** The open sessions that may read `space` (an empty set when nobody is connected). */
export async function sessionsThatCanReadSpace(space: string): Promise<Set<string>> {
  const tokens = notificationSocket.openSessionTokens();

  if (tokens.length === 0) return new Set();

  return authStore.sessionsThatCanReadSpace(space, tokens);
}

/** Of `spaceReaders` (sessionsThatCanReadSpace of the page's space), the ones whose user may read the page itself. */
export async function sessionsThatCanReadPage(entry: PageIndexEntry, spaceReaders: ReadonlySet<string>): Promise<Set<string>> {
  if (spaceReaders.size === 0) return new Set();
  // spaceReaders are live sessions of active users (sessionsThatCanReadSpace); their owners in one query.
  const rows = await query<{ token: string; user_id: string }>('SELECT token, user_id FROM sessions WHERE token = ANY($1::text[])', [[...spaceReaders]]);

  const checks = await Promise.all(
    rows.map(async ({ token, user_id }) => {
      const user = await authStore.findUserById(user_id);

      if (!user || user.disabled) return null;

      return session.roleAtLeast(await session.effectivePageRole(user, entry), 'viewer') ? token : null;
    }),
  );

  return new Set(checks.filter((token): token is string => token !== null));
}
