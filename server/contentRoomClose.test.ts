import { browserSocketPolyfill } from './auth/testSocket.js';
/**
 * F2: the LAST-DISCONNECT path of y-websocket itself, not an imitation of it.
 * A real `WebsocketProvider` client closes; its failed save must leave the
 * SAME room in the served map for a reconnect, then commit and release it.
 *
 * `writePageContent` is wrapped only to make the first close save fail.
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
import { setPersistRetryBaseMsForTests } from './content/retryPolicy.js';
import { createRequire } from 'node:module';

const control = vi.hoisted(() => ({ failures: 0 }));

vi.mock('./content/pageContent.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/pageContent.js')>();

  return {
    ...actual,
    writePageContent: async (...args: Parameters<typeof actual.writePageContent>) => {
      if (control.failures > 0) {
        control.failures -= 1;
        throw new Error('simulated Postgres failure');
      }

      return actual.writePageContent(...args);
    },
  };
});

const collab = await import('./collab.js');

const require = createRequire(import.meta.url);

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

/** A session cookie on y-websocket's own `new WebSocketPolyfill(url)` construction. */


function waitSynced(provider: WebsocketProvider, timeoutMs = 10_000): Promise<void> {
  if (provider.synced) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('sync timeout')), timeoutMs);

    const onSync = (isSynced: boolean) => {
      if (isSynced) {
        clearTimeout(t);
        provider.off('sync', onSync);
        resolve();
      }
    };

    provider.on('sync', onSync);
  });
}

function serverDocs(): Map<string, Y.Doc> {
  return (require('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> }).docs;
}

async function waitFor(assertion: () => Promise<void>, ms = 2_500): Promise<void> {
  const end = Date.now() + ms;

  for (;;) {
    try {
      await assertion();

      return;
    } catch (err) {
      if (Date.now() > end) throw err;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
}

describe('F2: the real last-disconnect path keeps the served room', () => {
  it('a failed close save leaves the room served for a reconnect, then commits', async () => {
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map((a) => String(a)).join(' '));
    });
    setPersistRetryBaseMsForTests(2_000);
    const owner = await authStore.createUser({ email: `writer-f2-${Date.now()}@writer-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Writer F2 ${Date.now()}`, owner.id);
    let first: WebsocketProvider | undefined;
    let second: WebsocketProvider | undefined;

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'F2', kind: 'doc' });
      await storage.writeDocBody(page.id, '# F2\n\nbase\n');
      const session = await createTestSession(owner.id);
      const client = new Y.Doc();
      first = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, client, {
        WebSocketPolyfill: browserSocketPolyfill(session.headers),
        connect: true,
        disableBc: true,
      });
      await waitSynced(first);
      const room = serverDocs().get(page.id);
      expect(room).toBeDefined();

      // The edit goes on the wire before the close frame, so the server room
      // holds it when closeConn runs. The FIRST close save fails for real.
      client.getText('content').insert(client.getText('content').length, 'typed before close\n');
      control.failures = 1;
      first.destroy();
      first = undefined;

      await waitFor(async () => {
        expect(errors.some((line) => line.includes('[collab] failed to persist page'))).toBe(true);
      });
      // The dependency deleted the map entry synchronously; the close put the
      // SAME room back on a later microtask, so a reconnect joins it.
      expect(serverDocs().get(page.id)).toBe(room);

      const client2 = new Y.Doc();
      second = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, client2, {
        WebSocketPolyfill: browserSocketPolyfill(session.headers),
        connect: true,
        disableBc: true,
      });
      await waitSynced(second);
      await waitFor(async () => {
        expect(client2.getText('content').toString()).toContain('typed before close');
      });

      second.destroy();
      second = undefined;
      await waitFor(async () => {
        expect(await storage.readFreshDocBody(page.id)).toContain('typed before close');
        expect(serverDocs().get(page.id)).toBeUndefined();
      }, 6_000);
    } finally {
      first?.destroy();
      second?.destroy();
      control.failures = 0;
      setPersistRetryBaseMsForTests(2_000);
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 20_000);
});

/**
 * F2: y-websocket deletes the served entry after EVERY writeState call. A
 * second disconnect that joins the existing close must re-insert it too, or a
 * reconnect during the backoff opens a different, older room.
 */
describe('F2: a repeated disconnect keeps the same served room', () => {
  it('a reconnect during the backoff joins the unsaved room, not a new one', async () => {
    const errors: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      errors.push(args.map((a) => String(a)).join(' '));
    });
    setPersistRetryBaseMsForTests(5_000);
    const owner = await authStore.createUser({ email: `writer-f2b-${Date.now()}@writer-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Writer F2 Repeat ${Date.now()}`, owner.id);
    const providers: WebsocketProvider[] = [];

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'F2 Repeat', kind: 'doc' });
      await storage.writeDocBody(page.id, '# F2 Repeat\n\nbase\n');
      const session = await createTestSession(owner.id);

      const connect = (doc: Y.Doc): WebsocketProvider => {
        const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, doc, {
          WebSocketPolyfill: browserSocketPolyfill(session.headers),
          connect: true,
          disableBc: true,
        });

        providers.push(provider);

        return provider;
      };

      const firstDoc = new Y.Doc();
      const first = connect(firstDoc);
      await waitSynced(first);
      const room = serverDocs().get(page.id);
      expect(room).toBeDefined();
      firstDoc.getText('content').insert(firstDoc.getText('content').length, 'typed before close\n');
      control.failures = 1;
      first.destroy();
      await waitFor(async () => {
        expect(errors.some((line) => line.includes('[collab] failed to persist page'))).toBe(true);
      });
      expect(serverDocs().get(page.id)).toBe(room);

      // B joins the unsaved room and disconnects before the retry. Its close
      // joins the existing one; the dependency still deletes the entry.
      const secondDoc = new Y.Doc();
      const second = connect(secondDoc);
      await waitSynced(second);
      expect(secondDoc.getText('content').toString()).toContain('typed before close');
      second.destroy();
      const conns = (room as unknown as { conns?: Map<unknown, unknown> }).conns;
      await waitFor(async () => {
        expect(conns?.size ?? 0).toBe(0);
      });
      expect(serverDocs().get(page.id)).toBe(room);

      // C reconnects during the backoff: it must see A's unsaved text.
      const thirdDoc = new Y.Doc();
      const third = connect(thirdDoc);
      await waitSynced(third);
      await waitFor(async () => {
        expect(thirdDoc.getText('content').toString()).toContain('typed before close');
      });
      third.destroy();

      await waitFor(async () => {
        expect(await storage.readFreshDocBody(page.id)).toContain('typed before close');
        expect(serverDocs().get(page.id)).toBeUndefined();
      }, 10_000);
    } finally {
      for (const provider of providers) provider.destroy();
      control.failures = 0;
      setPersistRetryBaseMsForTests(2_000);
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  }, 25_000);
});
