import { browserSocketPolyfill } from './auth/testSocket.js';
/**
 * N7: a failed first-open seed must not become an empty, trusted room. The
 * real WebSocket handshake is refused; a later connection seeds from the
 * committed body and syncs it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as http from 'node:http';
import WS from 'ws';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as authStore from './fixture.js';
import { createTestSession } from './auth/testSessions.js';
import { createRequire } from 'node:module';

const control = vi.hoisted(() => ({ fail: false }));

vi.mock('./content/roomSnapshot.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/roomSnapshot.js')>();

  return {
    ...actual,
    initDocSnapshot: async (pageId: string, doc: Y.Doc) => {
      if (control.fail) throw new Error('simulated Postgres failure before the locked read');

      return actual.initDocSnapshot(pageId, doc);
    },
  };
});

const collab = await import('./collab.js');

let teardownSchema: () => Promise<void>;

let server: http.Server;

let port: number;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
  collab.initCollab();
  server = http.createServer();
  collab.attachToServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  port = typeof addr === 'object' && addr ? addr.port : 0;
});

afterAll(async () => {
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await teardownSchema();
});



function firstSyncOrError(provider: WebsocketProvider): Promise<'synced' | 'error'> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('neither sync nor connection error within 10 s')), 10_000);

    if (provider.synced) {
      clearTimeout(t);
      resolve('synced');

      return;
    }

    const onSync = (isSynced: boolean) => {
      if (!isSynced) return;
      clearTimeout(t);
      provider.off('sync', onSync);
      provider.off('connection-error', onError);
      resolve('synced');
    };

    const onError = () => {
      clearTimeout(t);
      provider.off('sync', onSync);
      provider.off('connection-error', onError);
      resolve('error');
    };

    provider.on('sync', onSync);
    provider.on('connection-error', onError);
  });
}

describe('N7: a failed first-open seed is not trusted', () => {
  it('the handshake fails, and a later connection seeds the committed body', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const owner = await authStore.createUser({ email: `first-fail-${Date.now()}@first-fail.test`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`First Open Failure ${Date.now()}`, owner.id);
    let first: WebsocketProvider | undefined;
    let second: WebsocketProvider | undefined;

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Fail', kind: 'doc' });
      // The committed body is nonempty and there is no snapshot: the locked
      // initializer is the only operation that can populate the room.
      const { loadSnapshot } = await import('./content/roomSnapshot.js');
      expect(await loadSnapshot(page.id)).toBeUndefined();
      const body = await storage.readFreshDocBody(page.id);
      expect(body.length).toBeGreaterThan(0);
      const session = await createTestSession(owner.id);

      control.fail = true;
      // The abandoned WSSharedDoc must be destroyed, or its Awareness interval
      // keeps the room and a timer alive after the 500 (N9). WSSharedDoc extends
      // the CJS Y.Doc that y-websocket itself loaded.
      const YC = createRequire(import.meta.url)('yjs') as typeof Y;
      const destroySpy = vi.spyOn(YC.Doc.prototype, 'destroy');
      const client1 = new Y.Doc();
      first = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, client1, {
        WebSocketPolyfill: browserSocketPolyfill(session.headers),
        connect: true,
        disableBc: true,
      });
      expect(await firstSyncOrError(first)).toBe('error');
      first.destroy();
      first = undefined;
      expect(collab.isDocSeeded(page.id)).toBe(false);
      expect(collab.isDocLive(page.id)).toBe(false);
      expect(destroySpy).toHaveBeenCalledTimes(1);

      control.fail = false;
      const client2 = new Y.Doc();
      second = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, client2, {
        WebSocketPolyfill: browserSocketPolyfill(session.headers),
        connect: true,
        disableBc: true,
      });
      await new Promise<void>((resolve, reject) => {
        if (second!.synced) return resolve();
        const t = setTimeout(() => reject(new Error('second sync timeout')), 10_000);
        second!.on('sync', (synced: boolean) => {
          if (!synced) return;
          clearTimeout(t);
          resolve();
        });
      });
      expect(client2.getText('content').toString()).toBe(body);
    } finally {
      control.fail = false;
      first?.destroy();
      second?.destroy();
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 25_000);
});
