import { browserWebSocket } from './auth/testSocket.js';
/**
 * `.agent/**` read contract, the live room (the /collab socket). An administrator acting as themselves connects to
 * a `.agent` page; an editor, a viewer and a holder of only a page grant are refused as for a page that is not
 * there; a share link that names the page connects without any session; a share link on a parent page does not
 * open the `.agent` page below it. The deeper `notes/.agent/x.md` is an ordinary room. Real PostgreSQL and a
 * real HTTP server with the real upgrade handler: `DATABASE_URL=… npx vitest run server/agentHiddenLive.test.ts`.
 */
import * as http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { textPage } from './content/fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import * as collab from './collab.js';
import { createShareLink } from './shares.js';
import * as storage from './fixture.js';
import { useAgentWorld } from './agentHidden.fixture.js';

describe('.agent read contract: the live room (real PG, real socket)', () => {
  const w = useAgentWorld();
  let server: http.Server;
  let port: number;
  const open: WebSocket[] = [];

  beforeAll(async () => {
    collab.initCollab();
    server = http.createServer();
    collab.attachToServer(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as { port: number }).port;
  });
  afterAll(async () => {
    for (const socket of open) socket.terminate();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  /** The status of the upgrade: 101 when the room opened. */
  async function connect(pageId: string, options: { headers?: Record<string, string>; share?: string }): Promise<number> {
    const url = `ws://127.0.0.1:${port}/collab/${encodeURIComponent(pageId)}${options.share ? `?share=${options.share}` : ''}`;
    const socket = new (browserWebSocket(options.headers))(url);
    open.push(socket);

    const status = await new Promise<number>((resolve) => {
      socket.once('open', () => resolve(101));
      socket.once('unexpected-response', (_req, response) => { response.resume(); resolve(response.statusCode ?? 0); });
      socket.once('error', () => resolve(0));
    });

    socket.terminate();

    return status;
  }

  const as = async (who: 'spaceAdmin' | 'instanceAdmin' | 'editor' | 'viewer' | 'grantee') => ({ headers: await sessionHeadersFor(w.users[who].id) });
  const shareOf = async (pageId: string) => (await createShareLink(pageId, w.users.spaceAdmin.id, 'view', 'http://sotai.test')).url.split('/share/')[1];

  it.each(['spaceAdmin', 'instanceAdmin'] as const)('%s connects to a .agent page and to the page below it', async (who) => {
    expect(await connect(w.ids.rules, await as(who))).toBe(101);
    expect(await connect(w.ids.deep, await as(who))).toBe(101);
  });

  it.each(['editor', 'viewer', 'grantee'] as const)('%s is refused with 404, as for a page that is not there', async (who) => {
    expect(await connect(w.ids.rules, await as(who))).toBe(404);
    expect(await connect(w.ids.deep, await as(who))).toBe(404);
  });

  it('a token is not accepted on the socket at all, an administrator\'s included', async () => {
    const status = await connect(w.ids.rules, {});
    expect([401, 404]).toContain(status);
  });

  it('the deeper notes/.agent/x.md is an ordinary room: an editor and a viewer connect', async () => {
    for (const who of ['editor', 'viewer'] as const) expect(await connect(w.ids.deeper, await as(who)), who).toBe(101);
    expect(await connect(w.ids.guide, await as('editor'))).toBe(101);
  });

  it('a share link that names the .agent page connects without a session, and for a signed-in editor whose own session has no access', async () => {
    const token = await shareOf(w.ids.rules);
    expect(await connect(w.ids.rules, { share: token })).toBe(101);
    expect(await connect(w.ids.rules, { ...(await as('editor')), share: token })).toBe(101);
    // The link names this page only: the page below it stays closed.
    expect(await connect(w.ids.deep, { share: token })).not.toBe(101);
  });

  it('a share link on the page that is the parent of the .agent folder does not open the .agent pages', async () => {
    const stamp = Date.now();
    const space = (await storage.createSpace(`Agent Live Parent ${stamp}`, w.users.spaceAdmin.id)).slug;

    try {
      await storage.setMembership(space, w.users.spaceAdmin.id, 'admin');
      await storage.setMembership(space, w.users.editor.id, 'editor');
      const parent = await textPage(space, '.agent.md', `# Live parent ${stamp}\n`);
      const rules = await textPage(space, '.agent/rules.md', `# Live rules ${stamp}\n`);
      const token = await shareOf(parent);
      expect(await connect(parent, { share: token }), 'the control: the link opens the parent').toBe(101);
      expect(await connect(rules, { share: token })).not.toBe(101);
      expect(await connect(rules, { ...(await as('editor')), share: token })).toBe(404);
      expect(await connect(rules, await as('spaceAdmin'))).toBe(101);
    } finally {
      await deleteTestSpace(space);
    }
  });
});
