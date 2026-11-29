/**
 * Shared fixture of the assistant analytics tests (analytics*.test.ts): the Fastify
 * app with the assistant routes, the three base users and the conversation seed
 * helpers. `vi.mock` is not used by these tests, so the fixture can live here.
 */
import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import type { ApiTokenScope, User } from '../../shared/contracts.js';
import { setUpTestSchema } from '../db/testSchema.js';
import { query } from '../db/pool.js';
import { HttpError } from '../errors.js';
import * as authStore from '../fixture.js';
import * as assistantStore from './store.js';
import { registerAssistantRoutes } from './routes.js';
import { registerAssistantAdminRoutes } from './adminRoutes.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { requireIdentity } from '../auth/identity.js';
import { createPersonalToken } from '../auth/tokens.js';

export interface AnalyticsFixture {
  teardownSchema: () => Promise<void>;
  app: FastifyInstance;
  alice: User;
  bob: User;
  admin: User;
  aliceHeaders: Record<string, string>;
  bobHeaders: Record<string, string>;
  adminHeaders: Record<string, string>;
  adminPat: string;
}

const cookieFor = async (user: User): Promise<Record<string, string>> => await sessionHeadersFor(user.id);

/** The per-file schema, the app and the three base users; `stamp` keeps the e-mail addresses unique. */
export async function setUpAnalyticsFixture(stamp: number): Promise<AnalyticsFixture> {
  const teardownSchema = await setUpTestSchema();
  const mk = (name: string, isAdmin: boolean) => authStore.createUser({ email: `an-${name}-${stamp}@test.local`, name: `An ${name}`, isAdmin });
  const [alice, bob, admin] = await Promise.all([mk('alice', false), mk('bob', false), mk('admin', true)]);
  const [aliceHeaders, bobHeaders, adminHeaders] = await Promise.all([cookieFor(alice), cookieFor(bob), cookieFor(admin)]);
  const adminPat = (await createPersonalToken(admin.id, 'an', ['read', 'write'] as ApiTokenScope[])).token;

  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerAssistantRoutes(protectedScope);
    registerAssistantAdminRoutes(protectedScope);
  });
  await app.ready();

  return { teardownSchema, app, alice, bob, admin, aliceHeaders, bobHeaders, adminHeaders, adminPat };
}

export async function newConversation(user: User, title = 'T') {
  return assistantStore.insertConversation({ userId: user.id, title, cursorAgentId: `agent-${randomUUID()}`, model: 'auto' });
}

/** A finished turn: user message + run row (with space) + assistant message linked to the run. */
export async function addTurn(conversationId: string, user: User, opts: { space?: string | null; question?: string } = {}) {
  const userMessage = await assistantStore.insertMessage(conversationId, 'user', opts.question ?? 'How do I deploy?');
  const answer = await assistantStore.insertMessage(conversationId, 'assistant', 'Like this.');
  const runId = randomUUID();
  await query(
    `INSERT INTO ai_runs (id, conversation_id, user_id, run_mode, status, space, user_message_id, message_id)
     VALUES ($1, $2, $3, 'ask', 'done', $4, $5, $6)`,
    [runId, conversationId, user.id, opts.space ?? null, userMessage.id, answer.id],
  );

  return { userMessage, answer, runId };
}

/** audit_log is written fire-and-forget: wait until `n` rows of `conversation_viewed` for the conversation exist. */
export async function waitForViews(conversationId: string, n: number) {
  for (let i = 0; i < 100; i += 1) {
    const rows = await query<{ n: string }>(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'assistant.conversation_viewed' AND target = $1`, [conversationId]);

    if (Number(rows[0]!.n) >= n) return;
    await new Promise((r) => setTimeout(r, 20));
  }

  throw new Error('audit rows did not appear');
}
