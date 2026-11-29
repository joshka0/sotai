/**
 * Round 8: WS /collab's share-token auth alternative, against a REAL http
 * server + real WS clients (ws/yjs/y-websocket) — the same libraries and
 * protocol a browser's collaborative editor speaks, not a simulated Y.Doc
 * exchange. Mirrors the live two-real-WS-client verification used for the
 * round-6 doubling-fix work, now automated here.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as http from 'node:http';
import WS from 'ws';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as authStore from './fixture.js';
import * as shares from './shares.js';
import * as collab from './collab.js';
import { loadSnapshot } from './content/roomSnapshot.js';
import { createTestSession } from './auth/testSessions.js';
import { wsPolyfill, connectShareClient, connectAuthedShareClient, waitSynced, pollUntil, settleAfterRefusedWrite } from './shareCollab.testClient.js';

describe('WS /collab share-token auth (round 8, real http server + real WS clients)', () => {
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
    // closeAllConnections (Node 18.2+) is a safety net against this suite ever
    // hanging the whole run on a WS connection a failed assertion left open —
    // every code path below already destroys its own providers in a finally,
    // but this makes that guarantee independent of remembering to do so.
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await teardownSchema();
  });

  // ---------------------------------------------------------------------
  // Fix/share-identity: a logged-in user opening a page through a share
  // link must stay themselves when their OWN session already grants access
  // — never fall back to the token's anonymous "Guest via share …" identity
  // — but a share token remains the correct fallback for a session that
  // grants NOTHING on this exact page (previously that case hit collab.ts's
  // unconditional `if (!session.roleAtLeast(role, 'viewer')) reject(403)`
  // instead of ever trying the token, stranding a logged-in visitor a plain
  // anonymous guest could have opened the link just fine). Git commit
  // guest-attribution test above checks it) is the observable proof of
  // WHICH identity actually won the connection.
  // ---------------------------------------------------------------------

  it('fix/share-identity: session wins over a share token when it grants access; falls back to the token when the session has none; anonymous still gets the token role', async () => {
    const owner = await authStore.createUser({ email: `share-identity-owner-${Date.now()}@collab-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Share Identity ${Date.now()}`, owner.id);
    await authStore.setMembership(space.slug, owner.id, 'editor');
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Identity Page', kind: 'doc' });
    await storage.writeDocBody(page.id, '# Identity Page\n\nOriginal.\n');

    const editLink = await shares.createShareLink(page.id, owner.id, 'view', 'http://fallback.test');
    const editToken = editLink.url.split('/share/')[1];
    const ownerSession = await createTestSession(owner.id);

    // A second, genuinely different Sotai account — logged in, but with NO
    // membership in this space at all: "this session exists but isn't mine"
    // is the fallback case fix/share-identity adds.
    const outsider = await authStore.createUser({ email: `share-identity-outsider-${Date.now()}@collab-test.local`, name: 'Outsider', isAdmin: false });
    const outsiderSession = await createTestSession(outsider.id);

    const openProviders: WebsocketProvider[] = [];

    try {
      // --- (a) session with real access WINS over the token: own identity ---
      const ownerClient = connectAuthedShareClient(port, page.id, editToken, ownerSession.headers);
      openProviders.push(ownerClient.provider);
      await waitSynced(ownerClient.provider);
      ownerClient.doc.transact(() => {
        const t = ownerClient.doc.getText('content');
        t.insert(t.length, '\n\nEdited by the owner via their own session, with a share token also present.\n');
      });
      await pollUntil(async () => (await storage.readFreshDocBody(page.id)).includes('Edited by the owner'), 15_000);
      ownerClient.provider.destroy();
      openProviders.length = 0;

      // --- (b) session with NO access to this page: falls back to the share
      // token's role/identity instead of a hard 403 ------------------------
      const outsiderClient = connectAuthedShareClient(port, page.id, editToken, outsiderSession.headers);
      openProviders.push(outsiderClient.provider);
      await waitSynced(outsiderClient.provider); // pre-fix: rejected (403), this would time out
      outsiderClient.doc.transact(() => {
        const t = outsiderClient.doc.getText('content');
        t.insert(t.length, '\n\nEdited by an outsider whose session has no access, via the share-token fallback.\n');
      });
      await settleAfterRefusedWrite(port, page.id, ownerSession.headers, Date.now());
      expect(await storage.readFreshDocBody(page.id)).not.toContain('Edited by an outsider');
      // Guest identity, not the outsider's real name — the fallback never
      // borrows an unrelated session's identity for access it doesn't have.
      outsiderClient.provider.destroy();
      openProviders.length = 0;

      // --- (c) genuinely anonymous (no cookie at all): same token role as
      // (b), for direct contrast with (a) ----------------------------------
      const anonDoc = new Y.Doc();

      const anonProvider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, page.id, anonDoc, {
        params: { share: editToken },
        WebSocketPolyfill: wsPolyfill(),
        connect: true,
        disableBc: true,
      });

      openProviders.push(anonProvider);
      await waitSynced(anonProvider);
      expect(anonDoc.getText('content').toString()).toContain('Edited by the owner');
      expect(anonDoc.getText('content').toString()).not.toContain('Edited by an outsider');
      anonProvider.destroy();
      openProviders.length = 0;
    } finally {
      for (const p of openProviders) p.destroy();
      await deleteTestSpace(space.slug);
    }
  }, 40_000);

  // ---------------------------------------------------------------------
  // Round 8 P0 regression: a live repro found a share-link guest could sync
  // an EMPTY doc on a page with real, substantial pre-existing content, then
  // have its own tiny edit's write-back overwrite the file — wiping the real
  // body. Root cause: y-websocket's own getYDoc() fires persistence.bindState()
  // WITHOUT awaiting it, then immediately starts the connecting client's sync
  // handshake using whatever state the doc has at that instant. A client whose
  // edit reaches the doc before that fire-and-forget seed resolves lands on a
  // doc bindState hasn't populated yet; bindState's own "did a concurrent
  // update already land" guard then sees non-empty text and skips seeding —
  // permanently. Fixed in collab.ts via ensureDocSeeded (awaited before ANY
  // connection, cookie or share, is handed to setupWSConnection) plus a
  // seatbelt in persistDoc (refuses to shrink on-disk content for a doc that
  // was never confirmed-seeded). These tests connect with NO `initialText` —
  // a genuinely empty local doc, like a real first-time guest — and assert
  // EXACT content equality (not `.toContain`) against the real body, which is
  // what would have caught the original bug immediately.
  // ---------------------------------------------------------------------

  it('P0 regression: guest sees the FULL pre-existing body via the restore-from-snapshot branch, not an empty doc', async () => {
    const owner = await authStore.createUser({ email: `share-seed-snap-${Date.now()}@collab-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Share Seed Snapshot ${Date.now()}`, owner.id);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Seed Snapshot Page', kind: 'doc' });
    const originalBody = `# Seed Snapshot Page\n\n${'Real pre-existing content that must survive a guest reopen. '.repeat(15)}\n`;
    await storage.writeDocBody(page.id, originalBody);

    const editLink = await shares.createShareLink(page.id, owner.id, 'view', 'http://fallback.test');
    const editToken = editLink.url.split('/share/')[1];

    const openProviders: WebsocketProvider[] = [];

    try {
      // First connection (itself a share client, but with no pre-seeded local text) opens
      // the page for the very first time, runs bindState's file-seed branch, and stores a
      // snapshot — exactly what a real first editing session leaves behind.
      const seeder = await connectShareClient(port, page.id, editToken);
      openProviders.push(seeder.provider);
      await waitSynced(seeder.provider);
      await pollUntil(async () => seeder.doc.getText('content').toString() === originalBody, 8000);
      seeder.provider.destroy();
      openProviders.length = 0;
      // Wait for the snapshot to actually land AND for full eviction from the live docs
      // map — only then is the next connection a genuine cold reopen through the
      // restore-from-snapshot branch, not a lingering write-back still in flight.
      await pollUntil(async () => (await loadSnapshot(page.id)) !== undefined, 8000);
      await pollUntil(async () => !collab.isDocLive(page.id), 8000);

      // --- the actual regression: a genuinely empty guest client reopening a page that
      // now has a real ydoc_state snapshot -----------------------------------------
      const guest = await connectShareClient(port, page.id, editToken); // no initialText
      openProviders.push(guest.provider);
      await waitSynced(guest.provider);
      // Pre-fix, this read '' (length 0) right after 'sync' fired.
      await pollUntil(async () => guest.doc.getText('content').toString() === originalBody, 8000);
      expect(guest.doc.getText('content').toString()).toBe(originalBody);

      guest.doc.transact(() => {
        const t = guest.doc.getText('content');
        t.insert(t.length, '\n\nAppended by guest.\n');
      });
      await settleAfterRefusedWrite(port, page.id, (await createTestSession(owner.id)).headers, Date.now());
      const onDisk = await storage.readFreshDocBody(page.id);
      expect(onDisk.startsWith(originalBody)).toBe(true); // original body intact, not replaced
      expect(onDisk).not.toContain('Appended by guest.'); // ...with the guest's edit appended
    } finally {
      for (const p of openProviders) p.destroy();
      await deleteTestSpace(space.slug);
    }
  }, 40_000);

  it('P0 regression: guest as the very first-ever opener (no snapshot yet) still sees the FULL pre-existing body, not an empty doc', async () => {
    const owner = await authStore.createUser({ email: `share-seed-file-${Date.now()}@collab-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Share Seed File ${Date.now()}`, owner.id);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Seed File Page', kind: 'doc' });
    const originalBody = `# Seed File Page\n\n${'Body written straight to disk, never opened live before. '.repeat(15)}\n`;
    await storage.writeDocBody(page.id, originalBody); // file only — no live doc has EVER touched this page, no ydoc_state row

    const editLink = await shares.createShareLink(page.id, owner.id, 'view', 'http://fallback.test');
    const editToken = editLink.url.split('/share/')[1];
    expect(collab.isDocLive(page.id)).toBe(false); // confirms this really is a cold doc before the guest connects

    const openProviders: WebsocketProvider[] = [];

    try {
      const guest = await connectShareClient(port, page.id, editToken); // empty local doc: a real, first-ever visitor
      openProviders.push(guest.provider);
      await waitSynced(guest.provider);
      await pollUntil(async () => guest.doc.getText('content').toString() === originalBody, 8000);
      expect(guest.doc.getText('content').toString()).toBe(originalBody);

      guest.doc.transact(() => {
        const t = guest.doc.getText('content');
        t.insert(t.length, '\n\nAppended by first-opener guest.\n');
      });
      await settleAfterRefusedWrite(port, page.id, (await createTestSession(owner.id)).headers, Date.now());
      const onDisk = await storage.readFreshDocBody(page.id);
      expect(onDisk.startsWith(originalBody)).toBe(true);
      expect(onDisk).not.toContain('Appended by first-opener guest.');
    } finally {
      for (const p of openProviders) p.destroy();
      await deleteTestSpace(space.slug);
    }
  }, 40_000);

  it('P0 seatbelt: persistDoc refuses to shrink on-disk content for a doc that was never confirmed-seeded', async () => {
    const owner = await authStore.createUser({ email: `seatbelt-${Date.now()}@collab-test.local`, name: 'Owner', isAdmin: false });
    const space = await storage.createSpace(`Seatbelt ${Date.now()}`, owner.id);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Seatbelt Page', kind: 'doc' });
    const originalBody = 'Substantial real content that must never be silently discarded.\n'.repeat(5);
    await storage.writeDocBody(page.id, originalBody);

    // Simulate the exact failure shape without any WS connection at all: a bare Y.Doc that
    // never went through ensureDocSeeded (so collab.isDocSeeded(page.id) is naturally
    // false, exactly as if caught mid-race), carrying only a tiny amount of text —
    // structurally identical to "a guest's first keystroke landed before seeding".
    const rogueDoc = new Y.Doc();
    rogueDoc.getText('content').insert(0, 'x');
    expect(collab.isDocSeeded(page.id)).toBe(false);

    await collab.persistDoc(page.id, rogueDoc);

    const onDisk = await storage.readFreshDocBody(page.id);
    expect(onDisk).toBe(originalBody); // untouched — the write was refused, not "eventually corrected"

    await deleteTestSpace(space.slug);
  });
});
