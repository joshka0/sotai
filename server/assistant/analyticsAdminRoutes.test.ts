/**
 * Assistant analytics: the instance admin read side (conversations, one
 * conversation in full, who opened it, unanswered questions). Real PostgreSQL
 * (per-file schema), real routes via Fastify inject; no Cursor SDK is involved.
 * The shared fixture is in analytics.testApp.ts.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type {
  AdminAssistantAccess,
  AdminAssistantConversationDetail,
  AdminAssistantConversationViews,
  AdminAssistantConversationsResponse,
  AdminAssistantUnansweredResponse,
  User,
} from '../../shared/contracts.js';
import { query } from '../db/pool.js';
import * as authStore from '../fixture.js';
import { addTurn, newConversation, setUpAnalyticsFixture, waitForViews } from './analytics.testApp.js';

describe('assistant analytics (real PG, fastify inject)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  const stamp = Date.now();

  let alice: User;
  let bob: User;
  let admin: User;
  let aliceHeaders: Record<string, string>;
  let adminHeaders: Record<string, string>;
  let adminPat: string;

  beforeAll(async () => {
    ({ teardownSchema, app, alice, bob, admin, aliceHeaders, adminHeaders, adminPat } = await setUpAnalyticsFixture(stamp));
  });

  afterAll(async () => {
    await app?.close();
    await teardownSchema();
  });

  describe('admin endpoints', () => {
    let convAlice: string;
    let convBob: string;
    let aliceAnswer: string;

    beforeAll(async () => {
      const a = await newConversation(alice, 'alice docs');
      const t = await addTurn(a.id, alice, { space: 'admin-docs', question: 'Alice question one' });
      await addTurn(a.id, alice, { space: 'admin-docs', question: 'Alice question two' });
      const b = await newConversation(bob, 'bob ops');
      await addTurn(b.id, bob, { space: 'admin-ops', question: 'Bob question' });
      convAlice = a.id;
      convBob = b.id;
      aliceAnswer = t.answer.id;

      await query('INSERT INTO ai_message_feedback (message_id, user_id, rating) VALUES ($1, $2, $3)', [t.answer.id, alice.id, 'down']);
      await query(`INSERT INTO ai_conversation_surveys (conversation_id, user_id, after_message_id, answer) VALUES ($1, $2, $3, 'not_solved')`, [a.id, alice.id, t.answer.id]);
      await query(
        `INSERT INTO ai_unanswered_questions (conversation_id, run_id, user_id, space, question, reason, missing)
         VALUES ($1, $2, $3, 'admin-docs', 'Where is the SLA?', 'no_answer', 'no SLA page')`,
        [a.id, t.runId, alice.id],
      );
      await query(
        `INSERT INTO ai_unanswered_questions (conversation_id, user_id, space, question, reason) VALUES ($1, $2, 'admin-ops', 'Who is on call?', 'low_confidence')`,
        [b.id, bob.id],
      );
    });

    const getAs = (cookie: Record<string, string> | undefined, url: string, pat?: string) =>
      app.inject({ method: 'GET', url, headers: { ...(cookie ? { ...cookie } : {}), ...(pat ? { authorization: `Bearer ${pat}` } : {}) } });

    it('refuses a non-admin and a PAT (even an admin one) on every admin route', async () => {
      for (const url of ['/api/admin/assistant/access', '/api/admin/assistant/conversations', `/api/admin/assistant/conversations/${convAlice}`, '/api/admin/assistant/unanswered']) {
        expect((await getAs(aliceHeaders, url)).statusCode, `${url} non-admin`).toBe(403);
        expect((await getAs(undefined, url, adminPat)).statusCode, `${url} PAT`).toBe(403);
      }
    });

    it('lists conversations with counts and filters by space and user', async () => {
      const all = (await getAs(adminHeaders, '/api/admin/assistant/conversations')).json() as AdminAssistantConversationsResponse;
      expect(all.scope).toBe('instance');
      expect(all.total).toBeGreaterThanOrEqual(2);
      // no row in `spaces` for these slugs (never created in this schema): name null = "deleted"
      expect(all.spaces).toEqual(expect.arrayContaining([{ slug: 'admin-docs', name: null }, { slug: 'admin-ops', name: null }]));
      expect(all.users.map((u) => u.id)).toEqual(expect.arrayContaining([alice.id, bob.id]));
      const row = all.items.find((i) => i.conversationId === convAlice)!;
      expect(row).toMatchObject({
        space: 'admin-docs',
        firstQuestion: 'Alice question one',
        questions: 2,
        likes: 0,
        dislikes: 1,
        surveys: { solved: 0, partly: 0, notSolved: 1 },
        unanswered: 1,
        user: { id: alice.id },
      });

      const bySpace = (await getAs(adminHeaders, '/api/admin/assistant/conversations?space=admin-ops')).json() as AdminAssistantConversationsResponse;
      expect(bySpace.items.map((i) => i.conversationId)).toEqual([convBob]);
      expect(bySpace.total).toBe(1);

      const byUser = (await getAs(adminHeaders, `/api/admin/assistant/conversations?userId=${bob.id}`)).json() as AdminAssistantConversationsResponse;
      expect(byUser.items.map((i) => i.conversationId)).toEqual([convBob]);
      expect(byUser.items.every((i) => i.user.id === bob.id)).toBe(true);
      const both = (await getAs(adminHeaders, `/api/admin/assistant/conversations?userId=${bob.id}&space=admin-docs`)).json() as AdminAssistantConversationsResponse;
      expect(both.total).toBe(0);

      const paged = (await getAs(adminHeaders, '/api/admin/assistant/conversations?limit=1&offset=1')).json() as AdminAssistantConversationsResponse;
      expect(paged.items).toHaveLength(1);
      expect(paged.total).toBe(all.total);

      const today = new Date().toISOString().slice(0, 10);
      const inRange = (await getAs(adminHeaders, `/api/admin/assistant/conversations?from=${today}&to=${today}`)).json() as AdminAssistantConversationsResponse;
      expect(inRange.total).toBe(all.total);
      const future = (await getAs(adminHeaders, '/api/admin/assistant/conversations?from=2999-01-01')).json() as AdminAssistantConversationsResponse;
      expect(future.total).toBe(0);

      expect((await getAs(adminHeaders, '/api/admin/assistant/conversations?limit=500')).statusCode).toBe(400);
      expect((await getAs(adminHeaders, '/api/admin/assistant/conversations?userId=nope')).statusCode).toBe(400);
    });

    it('opens a conversation in full with feedback, space, surveys and unanswered, and 404s a missing one', async () => {
      const detail = (await getAs(adminHeaders, `/api/admin/assistant/conversations/${convAlice}`)).json() as AdminAssistantConversationDetail;
      expect(detail.user.id).toBe(alice.id);
      expect(detail.messages).toHaveLength(4);
      expect(detail.hiddenMessages).toBe(0);
      expect(detail.messages.every((m) => m.space === 'admin-docs')).toBe(true);
      expect(detail.messages.find((m) => m.id === aliceAnswer)?.feedback).toBe('down');
      expect(detail.messages.filter((m) => m.role === 'user').every((m) => m.feedback === null)).toBe(true);
      expect(detail.surveys).toMatchObject([{ afterMessageId: aliceAnswer, answer: 'not_solved' }]);
      expect(detail.unanswered).toMatchObject([{ question: 'Where is the SLA?', userQuestion: 'Alice question one', reason: 'no_answer', space: 'admin-docs' }]);

      expect((await getAs(adminHeaders, `/api/admin/assistant/conversations/${randomUUID()}`)).statusCode).toBe(404);
      expect((await getAs(adminHeaders, '/api/admin/assistant/conversations/not-a-uuid')).statusCode).toBe(404);

      // opening someone else's dialog leaves an audit entry (written fire-and-forget)
      let audited = 0;

      for (let i = 0; i < 50 && audited === 0; i += 1) {
        const rows = await query<{ n: string }>(`SELECT COUNT(*) AS n FROM audit_log WHERE action = 'assistant.conversation_viewed' AND target = $1 AND actor_id = $2`, [convAlice, admin.id]);
        audited = Number(rows[0]!.n);

        if (audited === 0) await new Promise((r) => setTimeout(r, 20));
      }

      expect(audited).toBeGreaterThan(0);
    });

    it('lists who opened a conversation, newest first, without auditing the read itself', async () => {
      const viewsOf = async (id: string) => (await getAs(adminHeaders, `/api/admin/assistant/conversations/${id}/views`)).json() as AdminAssistantConversationViews;
      const fresh = await newConversation(alice, 'views');
      await addTurn(fresh.id, alice, { space: 'admin-docs', question: 'Views question' });
      expect((await viewsOf(fresh.id)).items).toEqual([]);

      expect((await getAs(adminHeaders, `/api/admin/assistant/conversations/${fresh.id}`)).statusCode).toBe(200);
      await waitForViews(fresh.id, 1);
      // the same dialog opened with an upper-case id is still the same conversation in the log
      expect((await getAs(adminHeaders, `/api/admin/assistant/conversations/${fresh.id.toUpperCase()}`)).statusCode).toBe(200);
      await waitForViews(fresh.id, 2);

      const views = await viewsOf(fresh.id);
      expect(views.total).toBe(2);
      expect(views.items).toHaveLength(2);
      expect(views.items.every((v) => v.user?.id === admin.id && v.user.email === admin.email)).toBe(true);
      expect(Date.parse(views.items[0]!.at)).toBeGreaterThanOrEqual(Date.parse(views.items[1]!.at));

      // reading the log wrote nothing
      await viewsOf(fresh.id);
      await new Promise((r) => setTimeout(r, 100));
      const count = await query<{ n: string }>(`SELECT COUNT(*) AS n FROM audit_log WHERE target = $1`, [fresh.id]);
      expect(Number(count[0]!.n)).toBe(2);

      // an account deleted since: the entry stays, the user is null
      const gone = await authStore.createUser({ email: `an-gone-${stamp}@test.local`, name: 'An gone', isAdmin: true });
      await query(`INSERT INTO audit_log (actor_id, action, target) VALUES ($1, 'assistant.conversation_viewed', $2)`, [gone.id, fresh.id]);
      await query('DELETE FROM users WHERE id = $1', [gone.id]);
      const after = await viewsOf(fresh.id);
      expect(after.total).toBe(3);
      expect(after.items.filter((v) => v.user === null)).toHaveLength(1);

      expect((await getAs(adminHeaders, `/api/admin/assistant/conversations/${randomUUID()}/views`)).statusCode).toBe(404);
      expect((await getAs(adminHeaders, '/api/admin/assistant/conversations/not-a-uuid/views')).statusCode).toBe(404);
    });

    it('lists unanswered questions with filters', async () => {
      const all = (await getAs(adminHeaders, '/api/admin/assistant/unanswered')).json() as AdminAssistantUnansweredResponse;
      expect(all.total).toBeGreaterThanOrEqual(2);
      expect(all.items.map((i) => i.question)).toEqual(expect.arrayContaining(['Where is the SLA?', 'Who is on call?']));
      expect(all.spaces).toEqual(expect.arrayContaining([{ slug: 'admin-docs', name: null }, { slug: 'admin-ops', name: null }]));

      const byReason = (await getAs(adminHeaders, '/api/admin/assistant/unanswered?reason=low_confidence&space=admin-ops')).json() as AdminAssistantUnansweredResponse;
      expect(byReason.items.map((i) => i.question)).toEqual(['Who is on call?']);
      const bySpace = (await getAs(adminHeaders, '/api/admin/assistant/unanswered?space=admin-docs')).json() as AdminAssistantUnansweredResponse;
      // question = the assistant's restatement; userQuestion = the person's own message of the run (null without a run)
      expect(bySpace.items).toMatchObject([{ question: 'Where is the SLA?', userQuestion: 'Alice question one', missing: 'no SLA page', user: { id: alice.id } }]);
      const bobItems = (await getAs(adminHeaders, `/api/admin/assistant/unanswered?userId=${bob.id}`)).json() as AdminAssistantUnansweredResponse;
      expect(bobItems.items).toMatchObject([{ question: 'Who is on call?', userQuestion: null }]);
      const byUser = (await getAs(adminHeaders, `/api/admin/assistant/unanswered?userId=${bob.id}`)).json() as AdminAssistantUnansweredResponse;
      expect(byUser.total).toBe(1);
      expect((await getAs(adminHeaders, '/api/admin/assistant/unanswered?reason=other')).statusCode).toBe(400);
    });
  });
});
