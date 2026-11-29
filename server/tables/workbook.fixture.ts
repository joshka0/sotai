/** The shared world of the workbook tests: real PostgreSQL, Fastify routes, sessions and MCP (ADR 0032). */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, beforeAll, expect } from 'vitest';
import type { TableColumn, TableRow, User } from '../../shared/contracts.js';
import { requireIdentity } from '../auth/identity.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { createPersonalToken } from '../auth/tokens.js';
import { deleteTestSpace, setUpTestSchema } from '../db/testSchema.js';
import { HttpError } from '../errors.js';
import { registerRoutes } from '../routes.js';
import { registerPublicShareRoutes } from '../shareRoutes.js';
import * as storage from '../fixture.js';
import { registerTableRoutes } from './routes.js';


export const stamp = Date.now();

export const SECRET_COSTS = ['4217', '9186'];

export let teardown: () => Promise<void>;

export let app: FastifyInstance;

export let owner: User;

export let reader: User;

export let outsider: User;

export let siteAdmin: User;

export let space: string;

const browserHeaders = new Map<string, Record<string, string>>();

export let readerToken = '';

export const ids = {
  secret: '',
  prices: '',
  orders: '',
  doc: '',
  sales: '',
};

export type Who = 'owner' | 'reader' | 'outsider' | 'siteAdmin';

export const users = (): Record<Who, User> => ({ owner, reader, outsider, siteAdmin });

export async function http(who: Who | 'anonymous' | { token: string }, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) {
  const headers: Record<string, string> = {};

  if (typeof who === 'object') headers.authorization = `Bearer ${who.token}`;
  else if (who !== 'anonymous') Object.assign(headers, browserHeaders.get(who)!);
  const res = await app.inject({ method, url, headers, payload: payload as Record<string, unknown> | undefined });

  return { status: res.statusCode, text: res.body, json: <T = any>() => JSON.parse(res.body) as T };
}

export const col = (id: string, type: TableColumn['type'], extra: Partial<TableColumn> = {}): TableColumn => ({ id, name: id, type, ...extra });

export const row = (id: string, values: TableRow['values']): TableRow => ({ id, values });

/** Creates a table page (as the fixture owner) with the given columns and rows. */
export async function makeTable(title: string, columns: TableColumn[], rows: TableRow[] = [], parentPath = ''): Promise<string> {
  const meta = await storage.createPage({ space, parentPath, title: `${title} ${stamp}`, kind: 'table', columns });
  await setTable(meta.id, columns, rows);

  return meta.id;
}

export async function setTable(id: string, columns: TableColumn[], rows: TableRow[]): Promise<void> {
  const current = await storage.readFreshTableDoc(id);
  await storage.writeTableDoc(id, { ...current, columns, rows });
}

export const valuesOf = (rows: TableRow[], column: string) => rows.map((r) => r.values[column]);

export const restrictToOwner = async (id: string, grants: User[] = []) =>
  storage.setAccess(owner, await storage.requireEntry(id), 'restricted', grants.map((u) => ({ userId: u.id, role: 'viewer' as const })));

/** GET /api/tables/:id as `who`, rows only. */
export async function readRows(who: Parameters<typeof http>[0], id: string): Promise<TableRow[]> {
  const res = await http(who, 'GET', `/api/tables/${id}`);
  expect(res.status, res.text.slice(0, 300)).toBe(200);

  return res.json().rows;
}

export const setSpace = (slug: string): void => {
  space = slug;
};

export function useWorkbookWorld(): void {
  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const mk = (name: string, isAdmin = false) => storage.createUser({ email: `wb-${name}-${stamp}@example.com`, name, isAdmin, username: `wb${name.toLowerCase()}${stamp}` });
    owner = await mk('Owner');
    reader = await mk('Reader');
    outsider = await mk('Outsider');
    siteAdmin = await mk('Siteadmin', true);
    space = (await storage.createSpace(`Workbook ${stamp}`, owner.id)).slug;
    await storage.setMembership(space, owner.id, 'admin');
    await storage.setMembership(space, reader.id, 'viewer');

    for (const [who, user] of Object.entries(users())) browserHeaders.set(who, await sessionHeadersFor(user.id));
    readerToken = (await createPersonalToken(reader.id, 'reader agent', ['read'])).token;

    // A table the reader cannot read, a table the whole space reads, and an orders table that reads both.
    ids.secret = await makeTable('Secret costs', [col('sku', 'text'), col('cost', 'number')], [row('s0000001', { sku: 'A-17', cost: 4217 }), row('s0000002', { sku: 'B-22', cost: 9186 })]);
    await restrictToOwner(ids.secret);
    ids.prices = await makeTable('Prices', [col('sku', 'text'), col('price', 'number')], [row('p0000001', { sku: 'A-17', price: 12.5 }), row('p0000002', { sku: 'A-17', price: 2.5 }), row('p0000003', { sku: 'B-22', price: 8 })]);
    ids.orders = await makeTable(
      'Orders',
      [
        col('sku', 'text'),
        col('qty', 'number'),
        col('line', 'formula', { formula: 'sheets.prices.filter(value.sku == sku).map(value.price).sum() * qty', sheets: { prices: ids.prices } }),
        col('cost', 'formula', { formula: 'sheets.secret.filter(value.sku == sku).map(value.cost).sum()', sheets: { secret: ids.secret } }),
      ],
      [row('o0000001', { sku: 'A-17', qty: 2 }), row('o0000002', { sku: 'B-22', qty: 3 })],
    );
    ids.doc = (await storage.createPage({ space, parentPath: '', title: `Plain note ${stamp}`, kind: 'doc' })).id;
    app = Fastify();
    app.decorateRequest('authUser', null);
    app.setErrorHandler((err, _request, reply) => {
      if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

      return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
    });
    await app.register(fastifyCookieModule.default);
    registerPublicShareRoutes(app);
    await app.register(async (scope) => {
      scope.addHook('onRequest', requireIdentity);
      registerRoutes(scope);
      registerTableRoutes(scope);
    });
    await app.ready();
  }, 180_000);

  afterAll(async () => {
    await app?.close();

    if (space) await deleteTestSpace(space).catch(() => undefined);
    await teardown?.();
  });

  // ---------------------------------------------------------------------------
  // Q: reads show computed values
  // ---------------------------------------------------------------------------

}
