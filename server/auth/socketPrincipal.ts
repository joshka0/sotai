import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { WebSocketServer } from 'ws';
import { EXPECTED_PRINCIPAL_CLOSE_CODE, EXPECTED_PRINCIPAL_CODE } from '../../shared/expectedPrincipal.js';
import type { Identity } from './identity.js';
import { authConfig } from './config.js';
import { assertExpectedPrincipal, ExpectedPrincipalError, socketWritePrecondition } from './expectedPrincipal.js';

/** Refuse before any identity lookup so a sibling origin cannot probe user IDs. */
export function admitSocketOrigin(request: IncomingMessage, socket: Duplex): boolean {
  let originHeaders = 0;

  for (let index = 0; index < request.rawHeaders.length; index += 2) {
    if (request.rawHeaders[index]?.toLowerCase() === 'origin') originHeaders += 1;
  }

  if (originHeaders === 1 && request.headers.origin === authConfig().publicOrigin) return true;
  socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
  socket.destroy();

  return false;
}

/** A rejected handshake gets only a typed close, with no application connection. */
export function admitSocketPrincipal(
  identity: Identity | null, request: IncomingMessage, url: URL,
  server: WebSocketServer, socket: Duplex, head: Buffer,
): boolean {
  try {
    assertExpectedPrincipal(socketWritePrecondition(request.headers, url), identity
      ? { kind: 'session', userId: identity.user.id }
      : { kind: 'anonymous' });

    return true;
  } catch (error) {
    if (!(error instanceof ExpectedPrincipalError)) throw error;
    server.handleUpgrade(request, socket, head, conn => {
      conn.on('error', () => undefined);
      conn.close(EXPECTED_PRINCIPAL_CLOSE_CODE, EXPECTED_PRINCIPAL_CODE);
    });

    return false;
  }
}
