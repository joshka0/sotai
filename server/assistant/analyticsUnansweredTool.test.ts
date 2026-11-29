/**
 * Assistant analytics: the built-in report_unanswered_question tool. Real
 * PostgreSQL (per-file schema); no Cursor SDK is involved (the tool is built and
 * executed directly). The shared fixture is in analytics.testApp.ts.
 */
import { randomUUID } from 'node:crypto';
import type { SDKCustomTool } from '@cursor/sdk';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../../shared/contracts.js';
import { query } from '../db/pool.js';
import { buildAssistantTools } from './cursorTools.js';
import { addTurn, newConversation, setUpAnalyticsFixture } from './analytics.testApp.js';
import { RunWrites } from '../db/runWrites.js';

const toolCallContext = {} as Parameters<SDKCustomTool['execute']>[1];

describe('assistant analytics (real PG, fastify inject)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  const stamp = Date.now();

  let alice: User;

  beforeAll(async () => {
    ({ teardownSchema, app, alice } = await setUpAnalyticsFixture(stamp));
  });

  afterAll(async () => {
    await app?.close();
    await teardownSchema();
  });

  describe('report_unanswered_question tool', () => {
    it('writes a row with run, space and user in both modes and caps at 3 per run', async () => {
      const conv = await newConversation(alice);
      const { runId } = await addTurn(conv.id, alice, { space: 'docs' });
      const context = { writes: new RunWrites(), runId, conversationId: conv.id, space: 'docs', pageId: 'page-1', signal: new AbortController().signal };

      for (const mode of ['ask', 'agent'] as const) {
        const handle = await buildAssistantTools(alice, mode, context);
        expect(handle.tools.report_unanswered_question, mode).toBeDefined();
        await handle.close();
      }

      const handle = await buildAssistantTools(alice, 'ask', context);
      const report = handle.tools.report_unanswered_question!;
      const tool = { execute: (args: Record<string, string>) => report.execute(args, toolCallContext) };

      try {
        const first = await tool.execute({ question: 'How do I rotate the key?', reason: 'no_answer', missing: 'no runbook' });
        expect(first).toBe('Recorded. Continue answering the user.');
        const rows = await query<Record<string, string | null>>('SELECT * FROM ai_unanswered_questions WHERE run_id = $1', [runId]);
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
          conversation_id: conv.id,
          user_id: alice.id,
          space: 'docs',
          page_id: 'page-1',
          question: 'How do I rotate the key?',
          reason: 'no_answer',
          missing: 'no runbook',
        });

        expect(await tool.execute({ question: 'Second', reason: 'low_confidence' })).toBe('Recorded. Continue answering the user.');
        expect(await tool.execute({ question: 'Third', reason: 'low_confidence' })).toBe('Recorded. Continue answering the user.');
        expect(await tool.execute({ question: 'Fourth', reason: 'low_confidence' })).toBe('Already recorded.');
        const count = await query<{ n: string }>('SELECT COUNT(*) AS n FROM ai_unanswered_questions WHERE run_id = $1', [runId]);
        expect(Number(count[0]!.n)).toBe(3);

        // invalid input is an error result, not a throw
        const bad = await tool.execute({ question: '', reason: 'nope' });
        expect(bad).toMatchObject({ isError: true });
      } finally {
        await handle.close();
      }
    });

    it('records the same question once per run, even when the model repeats it (sequentially or at once)', async () => {
      const conv = await newConversation(alice);
      const first = await addTurn(conv.id, alice, { space: 'docs' });
      const second = await addTurn(conv.id, alice, { space: 'docs' });
      const handleFor = (runId: string) => buildAssistantTools(alice, 'ask', { writes: new RunWrites(), runId, conversationId: conv.id, space: 'docs', pageId: null, signal: new AbortController().signal });
      const rowsOf = (runId: string) => query<{ question: string; reason: string; missing: string | null }>('SELECT question, reason, missing FROM ai_unanswered_questions WHERE run_id = $1', [runId]);

      const h1 = await handleFor(first.runId);
      const h2 = await handleFor(second.runId);

      try {
        const report = (h: typeof h1) => (args: Record<string, string>) => h.tools.report_unanswered_question!.execute(args, toolCallContext);
        const r1 = report(h1);

        expect(await r1({ question: 'Where is the SLA?', reason: 'no_answer' })).toBe('Recorded. Continue answering the user.');
        // same question again: other case/spacing/punctuation, and now with "missing" — ignored, but fills the empty "missing"
        expect(await r1({ question: '  where is  the SLA ', reason: 'low_confidence', missing: 'No SLA page' })).toBe('Already recorded.');
        expect(await r1({ question: 'Where is the SLA?', reason: 'no_answer', missing: 'A later, different note' })).toBe('Already recorded.');
        expect(await rowsOf(first.runId)).toEqual([{ question: 'Where is the SLA?', reason: 'no_answer', missing: 'No SLA page' }]);

        // a different question of the same run is still recorded
        expect(await r1({ question: 'Who is on call?', reason: 'no_answer' })).toBe('Recorded. Continue answering the user.');
        expect(await rowsOf(first.runId)).toHaveLength(2);

        // parallel duplicate calls (one step with two tool calls) do not both insert
        const results = await Promise.all([1, 2, 3].map(() => report(h2)({ question: 'Parallel question', reason: 'no_answer' })));
        expect(results.filter((r) => r === 'Recorded. Continue answering the user.')).toHaveLength(1);
        expect(await rowsOf(second.runId)).toHaveLength(1);

        // another run may report the same question
        expect(await report(h2)({ question: 'Where is the SLA?', reason: 'no_answer' })).toBe('Recorded. Continue answering the user.');
      } finally {
        await h1.close();
        await h2.close();
      }
    });

    it('asks the model to link the pages it read in "missing" (Markdown relative links, never invented)', async () => {
      const handle = await buildAssistantTools(alice, 'ask', { writes: new RunWrites(), runId: randomUUID(), conversationId: randomUUID(), space: null, pageId: null, signal: new AbortController().signal });

      try {
        const schema = handle.tools.report_unanswered_question!.inputSchema as { properties: { missing: { description: string } } };
        const description = schema.properties.missing.description;
        expect(description).toContain('[<title>](/s/<space>/p/<id>)');
        expect(description).toMatch(/Never invent a link/);
        expect(description).toMatch(/read in this run/);
      } finally {
        await handle.close();
      }
    });

    it('returns an error result (does not throw) when the database write fails', async () => {
      const handle = await buildAssistantTools(alice, 'ask', { writes: new RunWrites(), runId: randomUUID(), conversationId: randomUUID(), space: null, pageId: null, signal: new AbortController().signal });

      try {
        // the conversation does not exist: the FK violation must come back as isError
        const result = await handle.tools.report_unanswered_question!.execute({ question: 'Q', reason: 'no_answer' }, toolCallContext);
        expect(result).toMatchObject({ isError: true });
      } finally {
        await handle.close();
      }
    });
  });

});
