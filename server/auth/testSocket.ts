import WS from 'ws';
import { authConfig } from './config.js';
import { EXPECTED_PRINCIPAL_HEADER, EXPECTED_PRINCIPAL_QUERY } from '../../shared/expectedPrincipal.js';

/** A raw socket client with the Origin and captured declaration a browser sends. */
export function browserWebSocket(headers: Record<string, string> = {}) {
  const cookie = headers.cookie;
  const declaration = headers[EXPECTED_PRINCIPAL_HEADER];
  const origin = authConfig().publicOrigin;

  return class extends WS {
    constructor(url: string | URL, protocols?: string | string[]) {
      const target = new URL(url);

      if (declaration !== undefined) target.searchParams.set(EXPECTED_PRINCIPAL_QUERY, declaration);
      super(target, protocols, { headers: { origin, ...(cookie ? { cookie } : {}) }, handshakeTimeout: 10_000 });
    }
  };
}

/** y-websocket expects the browser constructor type for its socket adapter. */
export function browserSocketPolyfill(headers: Record<string, string> = {}): typeof globalThis.WebSocket {
  return browserWebSocket(headers) as unknown as typeof globalThis.WebSocket;
}
