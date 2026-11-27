/**
 * Every open browser socket (collaborative editing at /collab, the
 * notification feed at /events) is authenticated once, at upgrade, with a
 * cookie session. This registry lets the sign-in layer end those sockets when
 * the credential behind them ends: on sign-out (that one session) and when an
 * instance admin disables a user (all of that user's sessions).
 *
 * One process holds the sockets it accepted; a deployment with several server
 * processes needs a broadcast of these two events (not built: one process
 * today, see server/collab.ts).
 */

/** WebSocket close code for "the credential ended" (application range 4000-4999). */
export const CLOSE_CODE_SIGNED_OUT = 4401;

export interface LiveConnection {
  userId: string;
  /** The Better Auth session token the upgrade was authenticated with. */
  sessionToken: string;
  close: (code: number, reason: string) => void;
}

const connections = new Set<LiveConnection>();

/** Adds a socket; call the returned function when the socket closes by itself. */
export function registerLiveConnection(connection: LiveConnection): () => void {
  connections.add(connection);

  return () => {
    connections.delete(connection);
  };
}

function closeWhere(match: (c: LiveConnection) => boolean, reason: string): number {
  let closed = 0;

  for (const connection of [...connections]) {
    if (!match(connection)) continue;
    connections.delete(connection);
    connection.close(CLOSE_CODE_SIGNED_OUT, reason);
    closed += 1;
  }

  return closed;
}

/** Closes the sockets opened with this session (sign-out, session revoked). */
export function closeSessionConnections(sessionToken: string): number {
  return closeWhere((c) => c.sessionToken === sessionToken, 'signed out');
}

/** Closes every socket of this user (disabled, all sessions revoked). */
export function closeUserConnections(userId: string): number {
  return closeWhere((c) => c.userId === userId, 'access ended');
}

/** Registers a socket opened with this session identity; returns the unregister function for its 'close'. */
export function bindToSession(identity: { user: { id: string }; credentialId: string }, socket: { close: (code: number, reason: string) => void }): () => void {
  return registerLiveConnection({ userId: identity.user.id, sessionToken: identity.credentialId, close: (code, reason) => socket.close(code, reason) });
}
