import { describe, expect, it } from 'vitest';
import config from './vite.config';

describe('dev server proxy', () => {
  // Without `ws: true` the Upgrade request of a socket path reaches the Vite server, which never answers it. The
  // browser's /events socket then hangs and the collab handshake queues behind it (6 connections per origin).
  it.each(['/collab', '/events'])('forwards the %s WebSocket upgrade to the API server', (path) => {
    const entry = (config as { server: { proxy: Record<string, unknown> } }).server.proxy[path];
    expect(entry).toMatchObject({ target: 'ws://localhost:4870', ws: true });
  });
});
