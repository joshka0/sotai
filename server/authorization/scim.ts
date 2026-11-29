/**
 * SCIM 2.0 for the Microsoft Entra provisioning service, under /scim/v2:
 * bearer authentication, application/scim+json transport, SCIM error bodies,
 * and the list and get reads. Writes are in scimUsers.ts and scimGroups.ts;
 * every write runs as the kernel actor `Sync`.
 */
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { HttpError } from '../errors.js';
import * as S from './store.js';
import { parseFilter, InvalidFilter, type Clause } from './scimFilter.js';
import {
  params,
  SCHEMA,
  ScimError,
  syncedGroup,
  syncedGroups,
  syncedUser,
  syncedUsers,
  withoutMembers,
  type ScimGroup,
  type ScimUser,
} from './scimResources.js';
import { registerUserWrites } from './scimUsers.js';
import { registerGroupWrites } from './scimGroups.js';

const MAX_PAGE = 100;

async function syncAuth(r: FastifyRequest): Promise<void> {
  const expected = process.env.FOLIO_SCIM_TOKEN;
  const given = /^Bearer (\S+)$/i.exec(r.headers.authorization ?? '')?.[1];
  const hash = (s: string) => createHash('sha256').update(s).digest();

  if (!expected || !given || !timingSafeEqual(hash(expected), hash(given))) throw new S.AuthorizationError(401, 'unauthorized');
}

const same = (a: string | undefined, b: string) => a !== undefined && a.toLowerCase() === b.toLowerCase();

const userFilters: Record<string, (u: ScimUser, v: string) => boolean> = {
  id: (u, v) => u.id === v,
  externalid: (u, v) => u.externalId === v,
  username: (u, v) => same(u.userName, v),
  'emails.value': (u, v) => same(u.emails[0]?.value, v),
  'emails[typeeq"work"].value': (u, v) => same(u.emails[0]?.value, v),
};

const groupFilters: Record<string, (g: ScimGroup, v: string) => boolean> = {
  id: (g, v) => g.id === v,
  externalid: (g, v) => g.externalId === v,
  displayname: (g, v) => same(g.displayName, v),
};

const listQuery = z.object({
  filter: z.string().optional(),
  startIndex: z.coerce.number().int().optional(),
  count: z.coerce.number().int().optional(),
  excludedAttributes: z.string().optional(),
  attributes: z.string().optional(),
});

function list<R>(r: FastifyRequest, all: R[], filters: Record<string, (x: R, v: string) => boolean>) {
  const q = listQuery.safeParse(r.query);

  if (!q.success) throw new ScimError(400, 'invalidValue', 'startIndex and count must be integers.');
  let clauses: Clause[] = [];

  if (q.data.filter !== undefined) {
    try {
      clauses = parseFilter(q.data.filter);
    } catch (e) {
      if (e instanceof InvalidFilter) throw new ScimError(400, 'invalidFilter', e.message);
      throw e;
    }
  }

  const tests = clauses.map((c) => {
    const test = filters[c.attribute];

    if (!test) throw new ScimError(400, 'invalidFilter', `Filtering on "${c.attribute}" is not supported.`);

    return (x: R) => test(x, c.value);
  });

  const matches = all.filter((x) => tests.every((t) => t(x)));

  const start = Math.max(1, q.data.startIndex ?? 1),
    count = Math.min(MAX_PAGE, Math.max(0, q.data.count ?? MAX_PAGE));

  const page = matches.slice(start - 1, start - 1 + count);

  return { schemas: [SCHEMA.list], totalResults: matches.length, startIndex: start, itemsPerPage: page.length, Resources: page };
}

function sendError(error: FastifyError | Error, reply: FastifyReply): FastifyReply {
  const status = error instanceof HttpError ? error.status : ((error as FastifyError).statusCode ?? 500);
  const scimType = error instanceof ScimError ? error.scimType : status === 400 ? 'invalidSyntax' : undefined;
  const detail = status >= 500 ? 'Internal error.' : error.message;
  // `reason` is the kernel's refusal code, as on /api routes (the HTTP authorization gate reads it).
  const reason = error instanceof S.AuthorizationError ? { reason: error.reason } : {};

  return reply
    .status(status)
    .type('application/scim+json')
    .send({ schemas: [SCHEMA.error], status: String(status), ...(scimType ? { scimType } : {}), detail, ...reason });
}

export async function registerScimRoutes(app: FastifyInstance): Promise<void> {
  await app.register(async (scim) => {
    // Entra sends request bodies as application/scim+json.
    scim.addContentTypeParser('application/scim+json', { parseAs: 'string' }, (_r, body, done) => {
      try {
        done(null, JSON.parse(body as string));
      } catch {
        done(new ScimError(400, 'invalidSyntax', 'The body is not valid JSON.'), undefined);
      }
    });
    scim.addHook('onRequest', syncAuth);
    scim.addHook('onSend', async (_r, reply, payload) => {
      reply.type('application/scim+json');

      return payload;
    });
    scim.setErrorHandler((error: Error, _r, reply) => sendError(error, reply));

    scim.get('/scim/v2/Users', async (r) => list(r, await syncedUsers(), userFilters));
    scim.get('/scim/v2/Users/:id', async (r) => syncedUser(params(r).id));
    const excludesMembers = (r: FastifyRequest) => /(^|,)\s*members\s*(,|$)/i.test(String((r.query as Record<string, unknown>).excludedAttributes ?? ''));
    scim.get('/scim/v2/Groups', async (r) => {
      const answer = list(r, await syncedGroups(), groupFilters);

      return excludesMembers(r) ? { ...answer, Resources: answer.Resources.map(withoutMembers) } : answer;
    });
    scim.get('/scim/v2/Groups/:key', async (r) => {
      const group = await syncedGroup(params(r).key);

      return excludesMembers(r) ? withoutMembers(group) : group;
    });
    registerUserWrites(scim);
    registerGroupWrites(scim);
  });
}
