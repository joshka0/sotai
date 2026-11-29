/**
 * Assistant analytics: answer feedback, the periodic survey, the built-in
 * report_unanswered_question tool and the admin read side. Real PostgreSQL
 * (per-file schema), real routes via Fastify inject; no Cursor SDK is involved
 * (the routes under test never reach it).
 *
 * This file holds the space-admin scope of the admin read side. Feedback and survey
 * are in analyticsFeedback.test.ts, the tool in analyticsUnansweredTool.test.ts, the
 * instance admin routes in analyticsAdminRoutes.test.ts; the shared fixture is in
 * analytics.testApp.ts.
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
  ApiTokenScope,
  User,
} from '../../shared/contracts.js';
import { query } from '../db/pool.js';
import * as authStore from '../fixture.js';
import * as assistantStore from './store.js';
import { sessionHeadersFor } from '../auth/testSessions.js';
import { createPersonalToken } from '../auth/tokens.js';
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

  const cookieFor = async (user: User): Promise<Record<string, string>> => await sessionHeadersFor(user.id);

  beforeAll(async () => {
    ({ teardownSchema, app, alice, bob, admin, aliceHeaders, adminHeaders } = await setUpAnalyticsFixture(stamp));
  });

  afterAll(async () => {
    await app?.close();
    await teardownSchema();
  });

  describe('space admin scope', () => {
    let s1: string;
    let s2: string;
    let s3: string;
    let spaceAdmin: User;
    let s2Admin: User;
    let editor: User;
    let viewer: User;
    let disabledAdmin: User;
    let spaceAdminHeaders: Record<string, string>;
    let s2AdminHeaders: Record<string, string>;
    let editorHeaders: Record<string, string>;
    let viewerHeaders: Record<string, string>;
    let disabledHeaders: Record<string, string>;
    let spaceAdminPat: string;

    // conversation of alice: S1 turn, S2 turn, a pre-migration pair (no run), a later S1 turn
    let convMixed: string;
    let convS2Only: string;
    let convBobS1: string;
    let s1Answer1: string;
    let s2Answer: string;
    let preAnswer: string;

    const getAs = (cookie: Record<string, string> | undefined, url: string, pat?: string) =>
      app.inject({ method: 'GET', url, headers: { ...(cookie ? { ...cookie } : {}), ...(pat ? { authorization: `Bearer ${pat}` } : {}) } });

    const listAs = async (cookie: Record<string, string>, qs = '') => (await getAs(cookie, `/api/admin/assistant/conversations${qs}`)).json() as AdminAssistantConversationsResponse;
    const unansweredAs = async (cookie: Record<string, string>, qs = '') => (await getAs(cookie, `/api/admin/assistant/unanswered${qs}`)).json() as AdminAssistantUnansweredResponse;

    beforeAll(async () => {
      s1 = `sa-one-${stamp}`;
      s2 = `sa-two-${stamp}`;
      s3 = `sa-three-${stamp}`;

      for (const slug of [s1, s2, s3]) {
        await query('INSERT INTO spaces (slug, name) VALUES ($1, $2)', [slug, `Name ${slug}`]);
      }

      const mk = (name: string) => authStore.createUser({ email: `sa-${name}-${stamp}@test.local`, name: `Sa ${name}`, isAdmin: false });
      [spaceAdmin, s2Admin, editor, viewer, disabledAdmin] = await Promise.all([mk('admin1'), mk('admin2'), mk('editor'), mk('viewer'), mk('disabled')]);
      // spaceAdmin: admin of S1 and S3 (S3 gets trashed below), only an editor in S2
      await authStore.setMembership(s1, spaceAdmin.id, 'admin');
      await authStore.setMembership(s3, spaceAdmin.id, 'admin');
      await authStore.setMembership(s2, spaceAdmin.id, 'editor');
      await authStore.setMembership(s2, s2Admin.id, 'admin');
      await authStore.setMembership(s1, editor.id, 'editor');
      await authStore.setMembership(s1, viewer.id, 'viewer');
      await authStore.setMembership(s1, disabledAdmin.id, 'admin');
      [spaceAdminHeaders, s2AdminHeaders, editorHeaders, viewerHeaders, disabledHeaders] = await Promise.all(
        [spaceAdmin, s2Admin, editor, viewer, disabledAdmin].map(cookieFor),
      );
      spaceAdminPat = (await createPersonalToken(spaceAdmin.id, 'sa', ['read', 'write'] as ApiTokenScope[])).token;

      const c = await newConversation(alice, 'mixed');
      const t1 = await addTurn(c.id, alice, { space: s1, question: 'S1 question' });
      const t2 = await addTurn(c.id, alice, { space: s2, question: 'S2 question secret' });
      // pre-migration messages: no run row, no space
      await assistantStore.insertMessage(c.id, 'user', 'Old question without a space');
      const pre = await assistantStore.insertMessage(c.id, 'assistant', 'Old answer without a space');
      const t3 = await addTurn(c.id, alice, { space: s1, question: 'S1 second question' });
      convMixed = c.id;
      s1Answer1 = t1.answer.id;
      s2Answer = t2.answer.id;
      preAnswer = pre.id;

      await query('INSERT INTO ai_message_feedback (message_id, user_id, rating) VALUES ($1, $2, $3), ($4, $2, $5), ($6, $2, $5)', [
        t1.answer.id, alice.id, 'up', t2.answer.id, 'down', pre.id,
      ]);
      await query(
        `INSERT INTO ai_conversation_surveys (conversation_id, user_id, after_message_id, answer, comment) VALUES
           ($1, $2, $3, 'solved', 'fine'), ($1, $2, $4, 'not_solved', 'secret S2 comment'), ($1, $2, $5, 'partly', 'secret old comment')`,
        [c.id, alice.id, t1.answer.id, t2.answer.id, pre.id],
      );
      await query(
        `INSERT INTO ai_unanswered_questions (conversation_id, run_id, user_id, space, question, reason) VALUES
           ($1, $2, $3, $4, 'S1 report', 'no_answer'),
           ($1, $5, $3, $6, 'S2 report secret', 'no_answer'),
           ($1, NULL, $3, NULL, 'Null space report secret', 'low_confidence'),
           ($1, $7, $3, $4, 'S1 later report', 'low_confidence')`,
        [c.id, t1.runId, alice.id, s1, t2.runId, s2, t3.runId],
      );

      const d = await newConversation(alice, 'only s2');
      await addTurn(d.id, alice, { space: s2, question: 'Only S2 question' });
      convS2Only = d.id;
      await query(`INSERT INTO ai_unanswered_questions (conversation_id, user_id, space, question, reason) VALUES ($1, $2, $3, 'S2 only report', 'no_answer')`, [d.id, alice.id, s2]);

      const b = await newConversation(bob, 'bob s1');
      await addTurn(b.id, bob, { space: s1, question: 'Bob S1 question' });
      convBobS1 = b.id;

      // S3 is trashed: the spaces row goes, memberships cascade; its runs stay in ai_runs
      const t = await newConversation(alice, 'trashed space');
      await addTurn(t.id, alice, { space: s3, question: 'Trashed space question' });
      await authStore.deleteSpace(s3, spaceAdmin.id);

      await authStore.updateUser(disabledAdmin.id, { disabled: true });
    });

    it('/access returns the scope: spaces for a space admin (trashed space excluded), instance for an instance admin, 403 for the rest', async () => {
      const get = async (cookie: Record<string, string>) => getAs(cookie, '/api/admin/assistant/access');
      expect((await get(spaceAdminHeaders)).json() as AdminAssistantAccess).toEqual({ scope: 'spaces', spaces: [s1], spaceRefs: [{ slug: s1, name: `Name ${s1}` }] });
      expect((await get(s2AdminHeaders)).json() as AdminAssistantAccess).toEqual({ scope: 'spaces', spaces: [s2], spaceRefs: [{ slug: s2, name: `Name ${s2}` }] });
      expect((await get(adminHeaders)).json() as AdminAssistantAccess).toEqual({ scope: 'instance', spaces: [], spaceRefs: [] });

      for (const [name, cookie] of [['editor', editorHeaders], ['viewer', viewerHeaders], ['alice', aliceHeaders]] as const) {
        expect((await get(cookie)).statusCode, name).toBe(403);
      }
    });

    it('refuses an editor, a viewer, a PAT of a space admin and a disabled space admin on every route', async () => {
      const urls = ['/api/admin/assistant/access', '/api/admin/assistant/conversations', `/api/admin/assistant/conversations/${convMixed}`, `/api/admin/assistant/conversations/${convMixed}/views`, '/api/admin/assistant/unanswered'];

      for (const url of urls) {
        expect((await getAs(editorHeaders, url)).statusCode, `${url} editor`).toBe(403);
        expect((await getAs(viewerHeaders, url)).statusCode, `${url} viewer`).toBe(403);
        expect((await getAs(undefined, url, spaceAdminPat)).statusCode, `${url} PAT`).toBe(403);
        expect((await getAs(disabledHeaders, url)).statusCode, `${url} disabled`).toBe(401);
        expect((await getAs(undefined, url)).statusCode, `${url} anonymous`).toBe(401);
      }
    });

    it('lists only conversations with a run in the admin\'s spaces, with counters over the visible part', async () => {
      const res = await listAs(spaceAdminHeaders);
      expect(res.scope).toBe('spaces');
      expect(res.items.map((i) => i.conversationId).sort()).toEqual([convMixed, convBobS1].sort());
      expect(res.total).toBe(2);
      // filter options: only the admin's spaces / users with a visible conversation
      expect(res.spaces).toEqual([{ slug: s1, name: `Name ${s1}` }]);
      expect(res.users.map((u) => u.id).sort()).toEqual([alice.id, bob.id].sort());

      const row = res.items.find((i) => i.conversationId === convMixed)!;
      expect(row).toMatchObject({
        space: s1,
        firstQuestion: 'S1 question',
        questions: 2,
        likes: 1,
        dislikes: 0,
        surveys: { solved: 1, partly: 0, notSolved: 0 },
        unanswered: 2,
        user: { id: alice.id },
      });
      // the dates describe the visible part, not the whole conversation
      expect(new Date(row.updatedAt).getTime()).toBeGreaterThanOrEqual(new Date(row.createdAt).getTime());

      // the instance admin sees the same conversation in full
      const full = (await listAs(adminHeaders)).items.find((i) => i.conversationId === convMixed)!;
      expect(full).toMatchObject({
        space: s1,
        questions: 4,
        likes: 1,
        dislikes: 2,
        surveys: { solved: 1, partly: 1, notSolved: 1 },
        unanswered: 4,
      });
      expect(JSON.stringify(res)).not.toMatch(/secret|Only S2|Trashed space/);
    });

    it('filters by user and by an own space; a space outside the admin\'s spaces is 403 (not an empty list)', async () => {
      expect((await listAs(spaceAdminHeaders, `?userId=${bob.id}`)).items.map((i) => i.conversationId)).toEqual([convBobS1]);
      expect((await listAs(spaceAdminHeaders, `?space=${s1}`)).total).toBe(2);

      for (const space of [s2, s3, 'admin-docs', 'no-such-space']) {
        expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations?space=${space}`)).statusCode, space).toBe(403);
        expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/unanswered?space=${space}`)).statusCode, space).toBe(403);
      }

      // the S2-only conversation belongs to the S2 admin, who in turn sees nothing of S1
      const s2List = await listAs(s2AdminHeaders);
      expect(s2List.items.map((i) => i.conversationId).sort()).toEqual([convMixed, convS2Only].sort());
      const s2Row = s2List.items.find((i) => i.conversationId === convMixed)!;
      expect(s2Row).toMatchObject({ space: s2, firstQuestion: 'S2 question secret', questions: 1, dislikes: 1, surveys: { notSolved: 1, solved: 0, partly: 0 }, unanswered: 1 });
      expect(JSON.stringify(s2List)).not.toContain('S1 question');
      // pagination applies to the visible set
      const paged = await listAs(spaceAdminHeaders, '?limit=1&offset=1');
      expect(paged.items).toHaveLength(1);
      expect(paged.total).toBe(2);
      expect((await listAs(spaceAdminHeaders, '?from=2999-01-01')).total).toBe(0);
    });

    it('opens only the visible part of a conversation and reports how many messages are hidden', async () => {
      const res = await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${convMixed}`);
      expect(res.statusCode).toBe(200);
      const detail = res.json() as AdminAssistantConversationDetail;
      expect(detail.messages.map((m) => m.content)).toEqual(['S1 question', 'Like this.', 'S1 second question', 'Like this.']);
      expect(detail.messages.every((m) => m.space === s1)).toBe(true);
      expect(detail.hiddenMessages).toBe(4);
      expect(detail.messages.find((m) => m.id === s1Answer1)?.feedback).toBe('up');
      expect(detail.surveys).toMatchObject([{ afterMessageId: s1Answer1, answer: 'solved', comment: 'fine' }]);
      expect(detail.unanswered.map((u) => u.question).sort()).toEqual(['S1 later report', 'S1 report']);
      expect(detail.user.id).toBe(alice.id);
      const ids = detail.messages.map((m) => m.id);
      expect(ids).not.toContain(s2Answer);
      expect(ids).not.toContain(preAnswer);
      expect(res.body).not.toMatch(/secret|Old question|Old answer|S2 /);
      expect(res.body).not.toContain(s2);

      // the instance admin still sees everything, nothing hidden
      const full = (await getAs(adminHeaders, `/api/admin/assistant/conversations/${convMixed}`)).json() as AdminAssistantConversationDetail;
      expect(full.messages).toHaveLength(8);
      expect(full.hiddenMessages).toBe(0);
      expect(full.surveys).toHaveLength(3);
      expect(full.unanswered).toHaveLength(4);

      // no visible run → 404, exactly like a missing conversation (S2-only, the trashed space, unknown, bad id)
      expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${convS2Only}`)).statusCode).toBe(404);
      const trashed = await query<{ id: string }>(`SELECT conversation_id AS id FROM ai_runs WHERE space = $1`, [s3]);
      expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${trashed[0]!.id}`)).statusCode).toBe(404);
      expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${randomUUID()}`)).statusCode).toBe(404);
      expect((await getAs(spaceAdminHeaders, '/api/admin/assistant/conversations/not-a-uuid')).statusCode).toBe(404);

      // the audit entry records the scope
      let meta: { scope?: string } | null = null;

      for (let i = 0; i < 50 && !meta; i += 1) {
        const rows = await query<{ meta: { scope?: string } | null }>(
          `SELECT meta FROM audit_log WHERE action = 'assistant.conversation_viewed' AND target = $1 AND actor_id = $2`,
          [convMixed, spaceAdmin.id],
        );

        meta = rows[0]?.meta ?? null;

        if (!meta) await new Promise((r) => setTimeout(r, 20));
      }

      expect(meta).toEqual({ scope: 'spaces' });
    });

    it('lists unanswered reports of the admin\'s spaces only (null-space and other spaces hidden)', async () => {
      const res = await unansweredAs(spaceAdminHeaders);
      expect(res.scope).toBe('spaces');
      expect(res.items.map((i) => i.question).sort()).toEqual(['S1 later report', 'S1 report']);
      expect(Object.fromEntries(res.items.map((i) => [i.question, i.userQuestion]))).toEqual({ 'S1 report': 'S1 question', 'S1 later report': 'S1 second question' });
      expect(res.total).toBe(2);
      expect(res.spaces).toEqual([{ slug: s1, name: `Name ${s1}` }]);
      expect(res.users.map((u) => u.id)).toEqual([alice.id]);
      expect((await unansweredAs(spaceAdminHeaders, `?space=${s1}&reason=low_confidence`)).items.map((i) => i.question)).toEqual(['S1 later report']);
      expect((await unansweredAs(spaceAdminHeaders, `?userId=${bob.id}`)).total).toBe(0);

      const s2Res = await unansweredAs(s2AdminHeaders);
      expect(s2Res.items.map((i) => i.question).sort()).toEqual(['S2 only report', 'S2 report secret']);

      const instance = await unansweredAs(adminHeaders);
      expect(instance.scope).toBe('instance');
      expect(instance.items.map((i) => i.question)).toEqual(expect.arrayContaining(['Null space report secret', 'S2 report secret', 'S1 report']));
    });

    it('returns the space name beside the slug everywhere; a trashed space has a null name', async () => {
      const asInstance = await listAs(adminHeaders, '?limit=200');
      expect(asInstance.spaces).toEqual(expect.arrayContaining([{ slug: s1, name: `Name ${s1}` }, { slug: s3, name: null }]));
      const bySlug = new Map(asInstance.items.map((i) => [i.space, i.spaceName]));
      expect(bySlug.get(s1)).toBe(`Name ${s1}`);
      expect(bySlug.get(s3)).toBeNull();

      const detail = (await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${convMixed}`)).json() as AdminAssistantConversationDetail;
      expect(detail.messages.filter((m) => m.space).every((m) => m.spaceName === `Name ${s1}`)).toBe(true);
      expect(detail.unanswered.every((u) => u.spaceName === `Name ${s1}`)).toBe(true);
      expect((await listAs(spaceAdminHeaders)).items.every((i) => i.spaceName === `Name ${s1}`)).toBe(true);
      expect((await unansweredAs(spaceAdminHeaders)).items.every((i) => i.spaceName === `Name ${s1}`)).toBe(true);
    });

    it('shows a space admin who opened a visible conversation (instance admins included) and 404s one they cannot see', async () => {
      // an instance admin and the space admin each open the mixed conversation
      expect((await getAs(adminHeaders, `/api/admin/assistant/conversations/${convMixed}`)).statusCode).toBe(200);
      expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${convMixed}`)).statusCode).toBe(200);
      await waitForViews(convMixed, 2);
      const views = (await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${convMixed}/views`)).json() as AdminAssistantConversationViews;
      const who = views.items.map((v) => v.user?.id);
      expect(who).toEqual(expect.arrayContaining([admin.id, spaceAdmin.id]));

      // convS2Only has no run in the space admin's space: indistinguishable from a missing one, log included
      expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${convS2Only}/views`)).statusCode).toBe(404);
      expect((await getAs(spaceAdminHeaders, `/api/admin/assistant/conversations/${randomUUID()}/views`)).statusCode).toBe(404);
      expect((await getAs(s2AdminHeaders, `/api/admin/assistant/conversations/${convBobS1}/views`)).statusCode).toBe(404);
      expect((await getAs(s2AdminHeaders, `/api/admin/assistant/conversations/${convS2Only}/views`)).statusCode).toBe(200);
    });

    it('never hands a space admin the user message of a run from another space, even when the report itself is in their space', async () => {
      const c = await newConversation(alice, 'cross-space report');
      const turn = await addTurn(c.id, alice, { space: s2, question: 'Secret S2 wording' });
      await query(
        `INSERT INTO ai_unanswered_questions (conversation_id, run_id, user_id, space, question, reason) VALUES ($1, $2, $3, $4, 'Cross-space restatement', 'no_answer')`,
        [c.id, turn.runId, alice.id, s1],
      );

      try {
        const own = (await unansweredAs(spaceAdminHeaders)).items.find((i) => i.question === 'Cross-space restatement');
        expect(own).toBeDefined();
        expect(own!.userQuestion).toBeNull();
        const asInstance = (await unansweredAs(adminHeaders)).items.find((i) => i.question === 'Cross-space restatement');
        expect(asInstance!.userQuestion).toBe('Secret S2 wording');
        expect(JSON.stringify(await unansweredAs(spaceAdminHeaders))).not.toContain('Secret S2 wording');
      } finally {
        await query('DELETE FROM ai_conversations WHERE id = $1', [c.id]);
      }
    });
  });
});
