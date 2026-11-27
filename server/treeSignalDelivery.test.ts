import type { TestSession } from './auth/testSessions.js';
/**
 * "The sidebar tree changed" live signal (02.10.2026), the rest of the real-PG cases:
 * a table page created through MCP, a page file that arrives from the git remote, a
 * lone change after a long busy run, an instance-visible space, a revoked session and a
 * removed member, and the batch reader check. The first cases and the description of
 * what these tests pin down are in treeSignal.test.ts; the fixture is in
 * treeSignal.testApp.ts.
 */
import * as http from 'node:http';
import type { FastifyInstance } from 'fastify';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as authStore from './fixture.js';
import * as session from './auth/session.js';
import { query } from './db/pool.js';
import { deleteTestSpace } from './db/testSchema.js';
import { buildSotaiMcpServer } from './mcp.js';
import * as storage from './fixture.js';
import { TREE_SIGNAL_CHANNEL } from './treeSignal.js';
import type { User } from '../shared/contracts.js';
import { createTestSession, endTestSession } from './auth/testSessions.js';
import { BUSY_QUIET_MS, MAX_WAIT_MS, setUpTreeSignalFixture, sleep, tearDownTreeSignalFixture, type EventsClient, type TreeSignalFixture } from './treeSignal.testApp.js';

// Real PG migrations in beforeAll and real sockets: generous limits so that a loaded machine fails nothing but speed.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 });

describe('tree-changed signal over /events (real PG, real files, real sockets)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let server: http.Server;
  let editorA: User;
  let viewerB: User;
  let stranger: User;
  let sessionA: TestSession;
  let sessionB: TestSession;
  let sessionStranger: TestSession;
  let clients: EventsClient[];
  let connect: TreeSignalFixture['connect'];
  let makeSpace: TreeSignalFixture['makeSpace'];

  beforeAll(async () => {
    ({ teardownSchema, app, server, editorA, viewerB, stranger, sessionA, sessionB, sessionStranger, clients, connect, makeSpace } = await setUpTreeSignalFixture());
  });

  afterEach(() => {
    for (const client of clients.splice(0)) client.close();
  });

  afterAll(async () => {
    await tearDownTreeSignalFixture({ app, server, teardownSchema });
  });

  it('a table page created through the MCP sotai_create_page tool (kind table) produces the signal', async () => {
    const b = await connect(sessionB);
    const slug = await makeSpace('table', [b]);

    const mcp = buildSotaiMcpServer({ user: editorA, scopes: ['read', 'write'], tokenId: 'tree-signal-token-table' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'tree-signal-test', version: '1.0.0' });
    await Promise.all([client.connect(clientTransport), mcp.connect(serverTransport)]);

    try {
      const result = await client.callTool({ name: 'sotai_create_page', arguments: { space: slug, parentPath: '', title: 'Quarterly Numbers Table', kind: 'table', columns: [{ name: 'Name', type: 'text' }] } });
      expect(result.isError).toBeFalsy();
    } finally {
      await client.close();
    }

    await b.waitForFrame(slug);
    expect(b.framesFor(slug)[0]).toEqual({ type: 'tree', space: slug, v: expect.any(Number) });
    expect(b.raw.join('\n')).not.toContain('Quarterly');
  });

  it('a lone change right after a long busy run is signalled within the busy quiet window, not when the throttle allows', async () => {
    const b = await connect(sessionB);
    const slug = await makeSpace('after-busy', [b]);
    const notify = () => query(`SELECT pg_notify('${TREE_SIGNAL_CHANNEL}', json_build_object('schema', current_schema(), 'space', $1::text)::text)`, [slug]);

    // A busy spell: a raw index notification every 80 ms for four seconds (the coalescer is deep into its throttle by now).
    const busyUntil = Date.now() + 4000;

    while (Date.now() < busyUntil) {
      await notify();
      await sleep(80);
    }

    await sleep(BUSY_QUIET_MS + 100); // the run's own last flush goes out; then one lone change shortly after it
    b.frames.length = 0;

    const changedAt = Date.now();
    await storage.createPage({ space: slug, parentPath: '', title: 'Lone Change After Busy Run', kind: 'doc' });
    await b.waitForFrame(slug, 1, 3000);
    const waited = Date.now() - changedAt;
    // createPage itself takes a few tens of ms; the signal must come one busy quiet window after its last write, nowhere near the throttle's 1.5 s ceiling.
    expect(waited).toBeLessThan(BUSY_QUIET_MS + 600);
  });

  it('an instance-visible space signals any active user; switching it back to private stops that', async () => {
    const n = await connect(sessionStranger);
    const slug = await makeSpace('instance', [n]);
    await authStore.setSpaceVisibility(slug, 'instance');

    await storage.createPage({ space: slug, parentPath: '', title: 'Visible To Everyone', kind: 'doc' });
    await n.waitForFrame(slug);
    await sleep(MAX_WAIT_MS / 2);

    await authStore.setSpaceVisibility(slug, 'private');
    n.frames.length = 0;
    await storage.createPage({ space: slug, parentPath: '', title: 'Private Again', kind: 'doc' });
    await sleep(MAX_WAIT_MS);
    expect(n.frames).toEqual([]);
  });

  it('a revoked session and a removed member stop receiving; a signal for another schema or garbage is ignored', async () => {
    const b = await connect(sessionB);
    const extraToken = await createTestSession(viewerB.id);
    const bSecondTab = await connect(extraToken);
    const slug = await makeSpace('revoked', [b, bSecondTab]);

    // Garbage and a foreign schema do nothing.
    await query(`SELECT pg_notify('${TREE_SIGNAL_CHANNEL}', 'not json at all')`);
    await query(`SELECT pg_notify('${TREE_SIGNAL_CHANNEL}', $1)`, [JSON.stringify({ schema: 'some_other_schema', space: slug })]);
    await query(`SELECT pg_notify('${TREE_SIGNAL_CHANNEL}', $1)`, [JSON.stringify({ schema: 'public' })]);
    await sleep(MAX_WAIT_MS / 2);
    expect(b.frames).toEqual([]);

    // Logging out one tab's session silences exactly that connection.
    await endTestSession(extraToken.token);
    await storage.createPage({ space: slug, parentPath: '', title: 'After Logout', kind: 'doc' });
    await b.waitForFrame(slug);
    await sleep(MAX_WAIT_MS / 2);
    expect(bSecondTab.frames).toEqual([]);

    // Removing the membership silences the rest.
    await authStore.removeMembership(slug, viewerB.id);
    b.frames.length = 0;
    await storage.createPage({ space: slug, parentPath: '', title: 'After Removal', kind: 'doc' });
    await sleep(MAX_WAIT_MS);
    expect(b.frames).toEqual([]);
  });

  it('the batch reader check agrees with effectiveRole for members, strangers, instance spaces and disabled users', async () => {
    const slug = await makeSpace('parity', []);
    const disabled = await authStore.createUser({ email: `ts-dis-${Date.now()}@t.local`, name: 'Disabled', isAdmin: false });
    await authStore.setMembership(slug, disabled.id, 'viewer');
    const disabledToken = await createTestSession(disabled.id);
    await authStore.updateUser(disabled.id, { disabled: true });

    const tokens = [sessionA.token, sessionB.token, sessionStranger.token, disabledToken.token, 'not-a-session-token'];
    const users: Array<User | undefined> = [editorA, viewerB, stranger, { ...disabled, disabled: true }, undefined];

    const check = async (): Promise<boolean[]> => {
      const allowed = await authStore.sessionsThatCanReadSpace(slug, tokens);

      return tokens.map((token) => allowed.has(token));
    };

    const expected = async (): Promise<boolean[]> => Promise.all(users.map(async (user) => (user ? (await session.effectiveRole(user, slug)) !== undefined : false)));

    expect(await check()).toEqual(await expected());
    expect(await check()).toEqual([true, true, false, false, false]);

    await authStore.setSpaceVisibility(slug, 'instance');
    expect(await check()).toEqual(await expected());
    expect(await check()).toEqual([true, true, true, false, false]);

    // A published space is open to the whole instance as well (public sites).
    await authStore.setSpaceVisibility(slug, 'public');
    expect(await check()).toEqual(await expected());
    expect(await check()).toEqual([true, true, true, false, false]);

    await deleteTestSpace(slug);
  });
});
