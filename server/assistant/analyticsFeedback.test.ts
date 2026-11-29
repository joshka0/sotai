/**
 * Assistant analytics: answer feedback and the periodic survey. Real PostgreSQL
 * (per-file schema), real routes via Fastify inject; no Cursor SDK is involved
 * (the routes under test never reach it). The shared fixture is in analytics.testApp.ts.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AssistantConversation, User } from '../../shared/contracts.js';
import { ASSISTANT_SURVEY_EVERY } from '../../shared/contracts.js';
import { query } from '../db/pool.js';
import { addTurn, newConversation, setUpAnalyticsFixture } from './analytics.testApp.js';

describe('assistant analytics (real PG, fastify inject)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  const stamp = Date.now();

  let alice: User;
  let aliceHeaders: Record<string, string>;
  let bobHeaders: Record<string, string>;

  const chat = async (cookie: Record<string, string>, conversationId: string) =>
    (await app.inject({ method: 'GET', url: `/api/assistant/chat?conversationId=${conversationId}`, headers: { ...cookie } })).json() as AssistantConversation;

  beforeAll(async () => {
    ({ teardownSchema, app, alice, aliceHeaders, bobHeaders } = await setUpAnalyticsFixture(stamp));
  });

  afterAll(async () => {
    await app?.close();
    await teardownSchema();
  });

  describe('feedback', () => {
    it('is owner-only, assistant-only, and upserts / deletes the rating', async () => {
      const conv = await newConversation(alice);
      const { userMessage, answer } = await addTurn(conv.id, alice);

      const put = (cookie: Record<string, string>, id: string, rating: 'up' | 'down' | null) =>
        app.inject({ method: 'PUT', url: `/api/assistant/messages/${id}/feedback`, payload: { rating }, headers: { ...cookie } });

      const up = await put(aliceHeaders, answer.id, 'up');
      expect(up.statusCode).toBe(200);
      expect(up.json()).toEqual({ messageId: answer.id, rating: 'up' });
      expect((await chat(aliceHeaders, conv.id)).messages.find((m) => m.id === answer.id)?.feedback).toBe('up');

      await put(aliceHeaders, answer.id, 'down');
      expect((await chat(aliceHeaders, conv.id)).messages.find((m) => m.id === answer.id)?.feedback).toBe('down');
      const rows = await query<{ n: string }>('SELECT COUNT(*) AS n FROM ai_message_feedback WHERE message_id = $1', [answer.id]);
      expect(Number(rows[0]!.n)).toBe(1);

      // not the owner, a user message, an unknown id: all 404 and nothing written
      expect((await put(bobHeaders, answer.id, 'up')).statusCode).toBe(404);
      expect((await put(aliceHeaders, userMessage.id, 'up')).statusCode).toBe(404);
      expect((await put(aliceHeaders, randomUUID(), 'up')).statusCode).toBe(404);
      expect((await app.inject({ method: 'PUT', url: `/api/assistant/messages/${answer.id}/feedback`, payload: { rating: 'meh' }, headers: { ...aliceHeaders } })).statusCode).toBe(400);
      expect((await chat(aliceHeaders, conv.id)).messages.find((m) => m.id === answer.id)?.feedback).toBe('down');

      const cleared = await put(aliceHeaders, answer.id, null);
      expect(cleared.json()).toEqual({ messageId: answer.id, rating: null });
      expect((await chat(aliceHeaders, conv.id)).messages.find((m) => m.id === answer.id)?.feedback).toBeNull();
    });
  });

  describe('survey', () => {
    const postSurvey = (cookie: Record<string, string>, conversationId: string, body: Record<string, unknown>) =>
      app.inject({ method: 'POST', url: `/api/assistant/conversations/${conversationId}/survey`, payload: body, headers: { ...cookie } });

    it(`is due after ${ASSISTANT_SURVEY_EVERY} answers, cleared by a survey, due again after ${ASSISTANT_SURVEY_EVERY} more`, async () => {
      const conv = await newConversation(alice);
      const answers: string[] = [];

      for (let i = 0; i < ASSISTANT_SURVEY_EVERY - 1; i += 1) answers.push((await addTurn(conv.id, alice)).answer.id);
      expect((await chat(aliceHeaders, conv.id)).surveyDue).toBeNull();

      answers.push((await addTurn(conv.id, alice)).answer.id);
      expect((await chat(aliceHeaders, conv.id)).surveyDue).toEqual({ afterMessageId: answers.at(-1) });

      const res = await postSurvey(aliceHeaders, conv.id, { afterMessageId: answers.at(-1), answer: 'partly', comment: '  half  ' });
      expect(res.statusCode).toBe(201);
      expect(res.json()).toEqual({ ok: true });
      expect((await chat(aliceHeaders, conv.id)).surveyDue).toBeNull();
      const saved = await query<{ answer: string; comment: string }>('SELECT answer, comment FROM ai_conversation_surveys WHERE conversation_id = $1', [conv.id]);
      expect(saved).toEqual([{ answer: 'partly', comment: 'half' }]);

      for (let i = 0; i < ASSISTANT_SURVEY_EVERY - 1; i += 1) answers.push((await addTurn(conv.id, alice)).answer.id);
      expect((await chat(aliceHeaders, conv.id)).surveyDue).toBeNull();
      answers.push((await addTurn(conv.id, alice)).answer.id);
      expect((await chat(aliceHeaders, conv.id)).surveyDue).toEqual({ afterMessageId: answers.at(-1) });

      // a skip counts as a survey too; answering the same message again replaces the answer
      await postSurvey(aliceHeaders, conv.id, { afterMessageId: answers.at(-1), answer: 'skipped' });
      expect((await chat(aliceHeaders, conv.id)).surveyDue).toBeNull();
      await postSurvey(aliceHeaders, conv.id, { afterMessageId: answers.at(-1), answer: 'solved' });
      const all = await query<{ n: string }>('SELECT COUNT(*) AS n FROM ai_conversation_surveys WHERE conversation_id = $1', [conv.id]);
      expect(Number(all[0]!.n)).toBe(2);
    });

    it('rejects a foreign conversation (404) and a message that is not an assistant message of it (400)', async () => {
      const conv = await newConversation(alice);
      const other = await newConversation(alice);
      const turn = await addTurn(conv.id, alice);
      const otherTurn = await addTurn(other.id, alice);

      expect((await postSurvey(bobHeaders, conv.id, { afterMessageId: turn.answer.id, answer: 'solved' })).statusCode).toBe(404);
      expect((await postSurvey(aliceHeaders, conv.id, { afterMessageId: turn.userMessage.id, answer: 'solved' })).statusCode).toBe(400);
      expect((await postSurvey(aliceHeaders, conv.id, { afterMessageId: otherTurn.answer.id, answer: 'solved' })).statusCode).toBe(400);
      expect((await postSurvey(aliceHeaders, conv.id, { afterMessageId: turn.answer.id, answer: 'great' })).statusCode).toBe(400);
    });
  });

});
