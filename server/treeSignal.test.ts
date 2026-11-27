import type { TestSession } from './auth/testSessions.js';
import { textPage } from './content/fixture.js';
import { transaction } from './authorization/store.js';
/**
 * "The sidebar tree changed" live signal (02.10.2026) — real PG (isolated
 * schema), real files, a real HTTP server with the real `/events` socket and
 * real `ws` clients carrying a session cookie.
 *
 * What these tests pin down:
 *  - every way a page appears/changes (REST, an MCP tool with a PAT-style
 *    actor, scanSpace after files show up on disk, a trash restore, rename,
 *    move, copy, delete, an access change) produces ONE kind of frame for the
 *    space's readers — and nothing for anybody else;
 *  - the frame is `{ type: 'tree', space, v }` and nothing more: no title, no
 *    path, no page id, not even for a page the reader is not allowed to see;
 *  - bursts are coalesced into a handful of frames;
 *  - a frame never reaches a revoked session, a non-member, or a connection
 *    whose space belongs to another database schema.
 *
 * Negative assertions wait a little after the positive one has arrived: the
 * frames for every recipient are written in the same synchronous loop, so
 * "the member got it and 150 ms later the stranger still has nothing" is a
 * real check, not a race that happens to pass.
 *
 * This file holds the sources of a signal (REST, MCP, files on disk, a trash restore,
 * rename / move / copy / delete / access changes) and the coalescing of a burst. The
 * rest of the DB cases are in treeSignalDelivery.test.ts, the pure coalescer in
 * treeSignalCoalescer.test.ts and the fixture in treeSignal.testApp.ts.
 */
import * as http from 'node:http';
import type { FastifyInstance } from 'fastify';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { query, queryOne } from './db/pool.js';
import { buildSotaiMcpServer } from './mcp.js';
import * as pageAccess from './fixture.js';
import * as storage from './fixture.js';
import { restoreTrashItem } from './trash/service.js';
import { TREE_SIGNAL_CHANNEL } from './treeSignal.js';
import type { User } from '../shared/contracts.js';
import { MAX_WAIT_MS, setUpTreeSignalFixture, sleep, tearDownTreeSignalFixture, type EventsClient, type TreeSignalFixture } from './treeSignal.testApp.js';

// Real PG migrations in beforeAll and real sockets: generous limits so that a loaded machine fails nothing but speed.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

describe('tree-changed signal over /events (real PG, real files, real sockets)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let server: http.Server;
  let editorA: User;
  let viewerB: User;
  let admin: User;
  let sessionA: TestSession;
  let sessionB: TestSession;
  let sessionStranger: TestSession;
  let clients: EventsClient[];
  let connect: TreeSignalFixture['connect'];
  let makeSpace: TreeSignalFixture['makeSpace'];

  beforeAll(async () => {
    ({ teardownSchema, app, server, editorA, viewerB, admin, sessionA, sessionB, sessionStranger, clients, connect, makeSpace } = await setUpTreeSignalFixture());
  });

  afterEach(() => {
    for (const client of clients.splice(0)) client.close();
  });

  afterAll(async () => {
    await tearDownTreeSignalFixture({ app, server, teardownSchema });
  });

  it('a page created over REST by user A reaches member B as a bare signal and reaches a non-member as nothing', async () => {
    const a = await connect(sessionA);
    const b = await connect(sessionB);
    const n = await connect(sessionStranger);
    const slug = await makeSpace('rest', [a, b, n]);

    const res = await app.inject({
      method: 'POST',
      url: '/api/pages',
      headers: sessionA.headers,
      payload: { space: slug, parentPath: '', title: 'Quarterly Secret Roadmap', kind: 'doc' },
    });

    expect(res.statusCode).toBeLessThan(300);
    const created = res.json() as { id: string; path: string };

    await b.waitForFrame(slug);
    await a.waitForFrame(slug); // the author's own tab also gets it — one extra cheap refetch there
    await sleep(150);

    expect(b.framesFor(slug)[0]).toEqual({ type: 'tree', space: slug, v: expect.any(Number) });
    expect(Object.keys(b.frames[0] as object).sort()).toEqual(['space', 'type', 'v']);
    const wire = b.raw.join('\n');
    expect(wire).not.toContain('Quarterly');
    expect(wire).not.toContain(created.id);
    expect(wire).not.toContain(created.path);
    expect(n.frames).toEqual([]);
    expect(n.raw.filter((text) => !text.includes('"ping"'))).toEqual([]);
  });

  it('a page created by an MCP tool call (token actor) produces the signal for members only', async () => {
    const b = await connect(sessionB);
    const n = await connect(sessionStranger);
    const slug = await makeSpace('mcp', [b, n]);

    const mcp = buildSotaiMcpServer({ user: editorA, scopes: ['read', 'write'], tokenId: 'tree-signal-token' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'tree-signal-test', version: '1.0.0' });
    await Promise.all([client.connect(clientTransport), mcp.connect(serverTransport)]);

    try {
      const result = await client.callTool({ name: 'sotai_create_page', arguments: { space: slug, parentPath: '', title: 'Made By An Agent' } });
      expect(result.isError).toBeFalsy();
    } finally {
      await client.close();
    }

    await b.waitForFrame(slug);
    await sleep(150);
    expect(b.framesFor(slug)[0]).toEqual({ type: 'tree', space: slug, v: expect.any(Number) });
    expect(b.raw.join('\n')).not.toContain('Made By An Agent');
    expect(n.frames).toEqual([]);
  });



  it('a trash restore produces the signal (the delete before it did too)', async () => {
    const b = await connect(sessionB);
    const n = await connect(sessionStranger);
    const slug = await makeSpace('trash', [b, n]);

    const page = await storage.createPage({ space: slug, parentPath: '', title: 'Doomed Page', kind: 'doc' });
    await b.waitForFrame(slug);
    b.frames.length = 0;
    await storage.deletePage(page.id, editorA.id);
    await b.waitForFrame(slug);
    await sleep(MAX_WAIT_MS / 2);
    b.frames.length = 0;
    n.frames.length = 0;

    const row = await queryOne<{ id: string }>('SELECT id FROM trash_items WHERE page_id = $1', [page.id]);
    expect(row).toBeDefined();
    await restoreTrashItem(editorA, row!.id);

    await b.waitForFrame(slug);
    await sleep(150);
    expect(b.framesFor(slug)[0]).toEqual({ type: 'tree', space: slug, v: expect.any(Number) });
    expect(b.raw.join('\n')).not.toContain('Doomed');
    expect(n.frames).toEqual([]);
  });

  it('a restricted page created by its owner still sends only the bare signal, and B really cannot see the page', async () => {
    const a = await connect(sessionA);
    const b = await connect(sessionB);
    const n = await connect(sessionStranger);
    const slug = await makeSpace('restricted', [a, b, n]);

    const page = await storage.createPage({ space: slug, parentPath: '', title: 'Salary Review Draft', kind: 'doc' });
    const entry = await storage.requireEntry(page.id);
    await pageAccess.setAccess(editorA, entry, 'restricted', []);

    await b.waitForFrame(slug);
    await sleep(MAX_WAIT_MS / 2);

    // The signal is the same for everybody who can read the space...
    for (const frame of b.framesFor(slug)) expect(frame).toEqual({ type: 'tree', space: slug, v: expect.any(Number) });
    const wire = b.raw.join('\n');
    expect(wire).not.toContain('Salary');
    expect(wire).not.toContain(page.id);
    expect(wire).not.toContain(page.path);
    // ...and the page itself is still hidden from B by the normal API path the client refetches through.
    expect((await pageAccess.readablePageIds(viewerB.id, slug, false)).has(page.id)).toBe(false);
    expect((await pageAccess.readablePageIds(editorA.id, slug, false)).has(page.id)).toBe(true);
    expect(n.frames).toEqual([]);
  });

  it('rename, move, duplicate, copy, delete and an access change each produce a signal; a content-only edit does not', async () => {
    const b = await connect(sessionB);
    const slug = await makeSpace('ops', [b]);
    const page = await storage.createPage({ space: slug, parentPath: '', title: 'Operations Page', kind: 'doc' });
    await b.waitForFrame(slug);
    await sleep(MAX_WAIT_MS / 2);

    const expectSignalAfter = async (label: string, action: () => Promise<unknown>): Promise<void> => {
      b.frames.length = 0;
      await action();
      await b.waitForFrame(slug, 1, 3000).catch((err: Error) => {
        throw new Error(`${label}: ${err.message}`);
      });
      await sleep(MAX_WAIT_MS / 2);
    };

    // A content-only edit leaves the tree alone: this is what keeps autosave quiet.
    b.frames.length = 0;
    await storage.writeDocBody(page.id, '# Operations Page\n\nOnly the body changed.\n');
    await sleep(MAX_WAIT_MS / 2);
    expect(b.framesFor(slug)).toEqual([]);

    await expectSignalAfter('rename', () => storage.renameDocDirect(page.id, 'Operations Page Renamed'));
    await expectSignalAfter('move', () => storage.movePage(page.id, 'archive'));
    await expectSignalAfter('duplicate', () => storage.duplicatePage(page.id));
    await expectSignalAfter('copy', () => storage.copyPage(page.id, slug, ''));
    await expectSignalAfter('access change', async () => {
      const entry = await storage.requireEntry(page.id);
      await pageAccess.setAccess(editorA, entry, 'restricted', []);
    });
    await expectSignalAfter('delete', () => storage.deletePage(page.id, editorA.id));
  });

  it('a burst of changes is coalesced: a 60-page import is fewer frames than pages, 200 raw index notifications are a handful', async () => {
    const b = await connect(sessionB);
    const slug = await makeSpace('burst', [b]);

    // What an import or a git pull looks like to the index: many files appear, one scan indexes them row by row.
    await transaction(async () => {
      for(let i=0;i<60;i++) await textPage(slug,`burst-page-${i}.md`,`# Burst Page ${i}\n\nBody.\n`);
    });
    await b.waitForFrame(slug);
    await sleep(MAX_WAIT_MS + 200);
    // How many frames depends on how fast this machine indexes (the pacing of a slow trickle is covered with fake timers above);
    // what must hold anywhere is: not one frame per page.
    const scanFrames = b.framesFor(slug).length;
    expect(scanFrames).toBeGreaterThanOrEqual(1);
    expect(scanFrames).toBeLessThan(60);

    // 200 raw notifications arriving at once, as a dense import produces them: a handful of frames at most.
    b.frames.length = 0;
    await Promise.all(
      Array.from({ length: 200 }, () => query(`SELECT pg_notify('${TREE_SIGNAL_CHANNEL}', json_build_object('schema', current_schema(), 'space', $1::text)::text)`, [slug])),
    );
    await b.waitForFrame(slug);
    await sleep(MAX_WAIT_MS + 200);
    const denseFrames = b.framesFor(slug);
    expect(denseFrames.length).toBeGreaterThanOrEqual(1);
    expect(denseFrames.length).toBeLessThanOrEqual(6);
    const versions = denseFrames.map((f) => f.v);
    expect([...versions].sort((x, y) => x - y)).toEqual(versions);
    expect(new Set(versions).size).toBe(versions.length);
  });

});
