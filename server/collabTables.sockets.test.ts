import { browserSocketPolyfill } from './auth/testSocket.js';
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as http from "node:http";
import WS from "ws";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";
import { setUpTestSchema, deleteTestSpace } from "./db/testSchema.js";
import * as storage from "./fixture.js";
import { pollUntil, waitSynced } from "./testWait.js";
import * as collab from "./collab.js";
import * as authStore from "./fixture.js";
import * as shares from "./shares.js";
import { query } from "./db/pool.js";
import { isTableParseError, parseTableFile } from "../shared/tables/index.js";
import { createTestSession } from "./auth/testSessions.js";
import { COLUMNS, fixtureDoc, rowById } from './collabTables.fixture.js';



describe('LIVE table editing over real websockets (spec §6.2 / §17.6)', () => {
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
  });;

  it('three logged-in clients edit while an anonymous share-link guest reads the same table', async () => {
    const owner = await authStore.createUser({ email: `t-owner-${Date.now()}@collab-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Live Table ${Date.now()}`, owner.id);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Weekly Plan', kind: 'table', columns: COLUMNS });
    await storage.writeTableDoc(page.id, fixtureDoc(page.id));

    const users = [owner];

    for (const name of ['Bea', 'Cy']) {
      const u = await authStore.createUser({ email: `t-${name}-${Date.now()}@collab-test.local`, name, isAdmin: false });
      users.push(u);
    }

    for (const u of users) await authStore.setMembership(space.slug, u.id, 'editor');
    const tokens = await Promise.all(users.map((u) => createTestSession(u.id)));

    const shareLink = await shares.createShareLink(page.id, owner.id, 'view', 'http://fallback.test');
    const shareToken = shareLink.url.split('/share/')[1];

    const providers: WebsocketProvider[] = [];

    try {
      // --- three cookie-authenticated clients ------------------------------
      const clients = tokens.map((t) => {
        const doc = new Y.Doc();

        const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, doc, {
          WebSocketPolyfill: browserSocketPolyfill(t.headers),
          connect: true,
          disableBc: true,
        });

        providers.push(provider);

        return { doc, provider };
      });

      // --- plus one anonymous guest on a share link ------------------------
      const guestDoc = new Y.Doc();

      const guestProvider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, guestDoc, {
        params: { share: shareToken },
        WebSocketPolyfill: browserSocketPolyfill(),
        connect: true,
        disableBc: true,
      });

      providers.push(guestProvider);
      const guest = { doc: guestDoc, provider: guestProvider };
      const all = [...clients, guest];

      await Promise.all(all.map((c) => waitSynced(c.provider)));

      // Every client received the REAL table over the wire — empty local docs,
      // exact equality (the round-8 P0 lesson: never assert with pre-seeded text).
      for (const c of all) {
        await pollUntil(() => collab.tableRoots(c.doc).rows.length === 3);
        expect(collab.tableDocFromYDoc(c.doc)).toEqual(fixtureDoc(page.id));
      }

      // --- all four edit AT THE SAME TIME ---------------------------------
      clients[0].doc.transact(() => collab.tableRoots(clients[0].doc).rows.get(0).set('owner', 'by-alice'), 'local');
      clients[1].doc.transact(() => collab.tableRoots(clients[1].doc).rows.get(1).set('status', 'DONE'), 'local');
      clients[2].doc.transact(() => {
        const t = collab.tableRoots(clients[2].doc).rows.get(2).get('goal') as Y.Text;
        t.insert(t.length, ' + carol was here');
      }, 'local');


      // Every client converges on all four edits, over the socket.
      for (const c of all) {
        await pollUntil(() => {
          const d = collab.tableDocFromYDoc(c.doc);

          return (
            d.rows.length === 3 &&
            d.rows[0].values.owner === 'by-alice' &&
            d.rows[1].values.status === 'DONE' &&
            String(d.rows[2].values.goal ?? '').includes('carol was here')
          );
        });
      }

      const converged = collab.tableDocFromYDoc(clients[0].doc);

      for (const c of all) expect(collab.tableDocFromYDoc(c.doc)).toEqual(converged);

      // ...and the debounced write-back put all of it in the real file.
      const entry = await storage.requireEntry(page.id);
      await pollUntil(async () => (await storage.readCommittedBody(entry.id)).includes('by-alice'));
      const parsed = parseTableFile(await storage.readCommittedBody(entry.id));
      expect(isTableParseError(parsed)).toBe(false);

      if (!isTableParseError(parsed)) {
        expect(parsed.rows).toHaveLength(3);
        expect(rowById(parsed, 'r0000001').values.owner).toBe('by-alice');
        expect(rowById(parsed, 'r0000002').values.status).toBe('DONE');
        expect(String(rowById(parsed, 'r0000003').values.goal)).toContain('carol was here');
        expect(parsed.rows.some(r => r.id === 'r000000g')).toBe(false);
      }

      // The page went through ensureDocSeeded, so a genuine bulk delete by a
      // real (seeded) session is ALLOWED — the seatbelt targets unseeded docs,
      // not small tables.
      expect(collab.isDocSeeded(page.id)).toBe(true);
      clients[0].doc.transact(() => collab.tableRoots(clients[0].doc).rows.delete(0, 3), 'local');
      await pollUntil(async () => {
        const p = parseTableFile(await storage.readCommittedBody(entry.id));

        return !isTableParseError(p) && p.rows.length === 0;
      });
    } finally {
      for (const p of providers) p.destroy();
      await query('DELETE FROM ydoc_state WHERE page_id = $1', [page.id]).catch(() => undefined);
      await deleteTestSpace(space.slug);
    }
  }, 60_000);

  it('a view-mode share guest can watch a table live but cannot write to it', async () => {
    const owner = await authStore.createUser({ email: `t-ro-${Date.now()}@collab-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Live Table RO ${Date.now()}`, owner.id);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Weekly Plan', kind: 'table', columns: COLUMNS });
    await storage.writeTableDoc(page.id, fixtureDoc(page.id));
    await authStore.setMembership(space.slug, owner.id, 'editor');

    const editorSession = await createTestSession(owner.id);
    const viewLink = await shares.createShareLink(page.id, owner.id, 'view', 'http://fallback.test');
    const viewToken = viewLink.url.split('/share/')[1];

    const providers: WebsocketProvider[] = [];

    try {
      const editorDoc = new Y.Doc();

      const editorProvider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, editorDoc, {
        WebSocketPolyfill: browserSocketPolyfill(editorSession.headers),
        connect: true,
        disableBc: true,
      });

      providers.push(editorProvider);
      await waitSynced(editorProvider);
      await pollUntil(() => collab.tableRoots(editorDoc).rows.length === 3);

      const viewerDoc = new Y.Doc();

      const viewerProvider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, viewerDoc, {
        params: { share: viewToken },
        WebSocketPolyfill: browserSocketPolyfill(),
        connect: true,
        disableBc: true,
      });

      providers.push(viewerProvider);
      await waitSynced(viewerProvider);

      // Reads land...
      editorDoc.transact(() => collab.tableRoots(editorDoc).rows.get(0).set('owner', 'editor-wrote'), 'local');
      await pollUntil(() => collab.tableDocFromYDoc(viewerDoc).rows[0]?.values.owner === 'editor-wrote');

      // ...writes do not.
      viewerDoc.transact(() => collab.tableRoots(viewerDoc).rows.get(1).set('owner', 'VIEWER-SHOULD-NOT-WRITE'), 'local');
      await new Promise((r) => setTimeout(r, 600));
      expect(collab.tableDocFromYDoc(editorDoc).rows[1].values.owner).toBe('va');
    } finally {
      for (const p of providers) p.destroy();
      await query('DELETE FROM ydoc_state WHERE page_id = $1', [page.id]).catch(() => undefined);
      await deleteTestSpace(space.slug);
    }
  }, 60_000);
});
