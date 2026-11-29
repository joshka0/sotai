import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Identity } from './identity.js';
import { registerLiveConnection } from './liveConnections.js';
import { outsideWriteCredential, runWithWriteCredential } from './writeCredential.js';
import { withTransaction } from '../db/pool.js';
import { HttpError } from '../errors.js';

/** Watch before recheck; keep the pending watcher until live registration finishes. */
export async function prepareSocketAdmission(
  identity: Identity | null, request: IncomingMessage, socket: Duplex,
  prepare: () => Promise<(() => void) | undefined>,
): Promise<void> {
  let ended = false;

  const unwatch = identity ? registerLiveConnection({
    userId: identity.user.id, sessionToken: identity.credentialId,
    close: () => { ended = true; socket.destroy(); },
  }) : () => undefined;

  try {
    const activate = await runWithWriteCredential(identity, request.headers, async () => {
      if (identity) await withTransaction(async () => undefined);

      if (ended || socket.destroyed) return;

      return prepare();
    });

    if (activate && !ended && !socket.destroyed) outsideWriteCredential(activate);
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 401) throw error;

    if (!socket.destroyed) {
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      socket.destroy();
    }
  } finally { unwatch(); }
}
