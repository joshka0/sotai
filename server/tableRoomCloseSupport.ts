/**
 * Shared set-up of the table room-close tests: the
 * collab socket server (`attachToServer`) and a Fastify app with the table
 * routes behind the identity guard and the write-credential context, as
 * `server/index.ts` installs them, on an isolated PostgreSQL schema. A room is
 * opened only by a real socket client, so it is seeded by `ensureDocSeeded`.
 */
import * as http from 'node:http';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import type { TableDoc } from '../shared/contracts.js';
import { isTableParseError, parseTableFile } from '../shared/tables/index.js';
import { requireIdentity } from './auth/identity.js';
import { createTestSession } from './auth/testSessions.js';
import { browserSocketPolyfill } from './auth/testSocket.js';
import { registerWriteCredentialContext } from './auth/writeCredential.js';
import * as collab from './collab.js';
import { COLUMNS, fixtureDoc } from './collabTables.fixture.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import * as fixture from './fixture.js';
import { registerTableRoutes } from './tables/routes.js';
import { pollUntil, waitSynced } from './testWait.js';

export interface Client { doc: Y.Doc; provider: WebsocketProvider }

export interface Table { id: string; contentId: string; headers: Record<string, string> }

export interface TableEnv {
  app: FastifyInstance;
  /** A table page with the three fixture rows and an editor's session headers. No room is open. */
  table: (label: string) => Promise<Table>;
  /** A socket client of the table's room, synced and holding the table. */
  connect: (table: Table) => Promise<Client>;
  /** Closes the client's socket and waits until the server released the room. */
  leaveAndClose: (table: Table, client: Client) => Promise<void>;
  /** The committed table, parsed from `page_content.body`. */
  committed: (table: Table) => Promise<TableDoc>;
  close: () => Promise<void>;
}

let serial = 0;

const unique = () => `${Date.now()}-${++serial}`;

export const rowsOf = (doc: Y.Doc) => collab.tableDocFromYDoc(doc).rows;

/** True when `check` holds within `ms`; an unmet condition is an observation, not a set-up error. */
export async function holdsWithin(check: () => Promise<boolean> | boolean, ms: number): Promise<boolean> {
  return pollUntil(check, ms, 50).then(() => true, () => false);
}

export async function startTableEnv(): Promise<TableEnv> {
  const teardown = await setUpTestSchema();
  collab.initCollab();
  const server = http.createServer();
  collab.attachToServer(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;

  const app = Fastify();
  registerWriteCredentialContext(app);
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => reply.status(err instanceof HttpError ? err.status : 500).send({ error: err instanceof Error ? err.message : 'error' }));
  await app.register(cookie);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerTableRoutes(scope);
  });
  await app.ready();

  const spaces: string[] = [];
  const clients: Client[] = [];

  return {
    app,
    table: async (label) => {
      const user = await fixture.createUser({ email: `editor-${unique()}@example.com`, name: 'Editor', isAdmin: false });
      const space = (await fixture.createSpace(`${label} ${unique()}`, user.id)).slug;
      spaces.push(space);
      await fixture.setMembership(space, user.id, 'editor');
      const page = await fixture.createPage({ space, parentPath: '', title: 'Weekly Plan', kind: 'table', columns: COLUMNS });
      await fixture.writeTableDoc(page.id, fixtureDoc(page.id));
      const contentId = (await fixture.requireEntry(page.id)).id;

      return { id: page.id, contentId, headers: (await createTestSession(user.id)).headers };
    },
    connect: async (table) => {
      const doc = new Y.Doc();

      const provider = new WebsocketProvider(`ws://127.0.0.1:${port}/collab`, table.id, doc, {
        WebSocketPolyfill: browserSocketPolyfill(table.headers), connect: true, disableBc: true,
      });

      const client = { doc, provider };
      clients.push(client);
      await waitSynced(provider);
      // The table arrives as an update when the room was seeded after the handshake.
      await pollUntil(() => collab.tableRoots(doc).rows.length > 0, 10_000, 25);

      return client;
    },
    leaveAndClose: async (table, client) => {
      client.provider.destroy();
      await pollUntil(() => !collab.isDocLive(table.id), 10_000, 10);
    },
    committed: async (table) => {
      const parsed = parseTableFile(await fixture.readCommittedBody(table.contentId));

      if (isTableParseError(parsed)) throw new Error(parsed.message);

      return parsed;
    },
    close: async () => {
      for (const client of clients) client.provider.destroy();
      await new Promise((resolve) => setTimeout(resolve, 300));
      await Promise.all(spaces.map((space) => deleteTestSpace(space).catch(() => {})));
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await app.close();
      await teardown();
    },
  };
}
