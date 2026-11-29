/**
 * Assistant run steps (ADR 0027) from a Cursor run, through the signed-in HTTP routes: the snapshot of the active
 * run, the replay with `since`, the steps saved with an answer (done, stopped, failed) and what is never stored or
 * logged. The mapping and the caps are in runSteps.cursor.test.ts.
 *
 * Real PostgreSQL (per-file schema), the real routes via Fastify inject, the real RunManager and the real Cursor
 * adapter. Only the Cursor SDK is replaced (cursorSdk.testApp.ts).
 */
import { describe, expect, it, vi } from 'vitest';
import type { AssistantRunInfo, AssistantStep } from '../../shared/contracts.js';
import { cursorSdk } from './runSteps.cursorSdk.testApp.js';

vi.hoisted(() => {
  process.env.ASSISTANT_DELTA_BATCH_MS = '3000';
});

vi.mock('@cursor/sdk', async () => (await import('./runSteps.cursorSdk.testApp.js')).cursorSdkModule);

// Writes ~/.cursor/cli-config.json: must never run from a test.
vi.mock('./cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));

import { deferred, stepEvents, thinking, toolCall, useCursorStepsFixture, type Ev } from './runSteps.cursor.testApp.js';
import { query, runs, waitUntil } from './sharedKeys.testApp.js';

describe('run steps saved, replayed and kept private (real PG, fastify inject, mocked Cursor SDK)', () => {
  const { req, cookies, startRun, eventsOf, runToEnd, savedMessage } = useCursorStepsFixture();

  it('AS15 a snapshot of the active run holds its steps so far in order, and a reconnect with since replays only the later step events', async () => {
    const gate1 = deferred();
    const gate2 = deferred();

    const started = await startRun(
      [toolCall('call-1', 'running'), { wait: gate1.promise }, toolCall('call-1', 'completed', { result: 'plan' }), toolCall('call-2', 'running'), { wait: gate2.promise }, toolCall('call-2', 'completed', { result: 'more' })],
      { result: 'Done.' },
    );

    const active = async () => (await req('GET', '/api/assistant/runs/active', cookies.member)).json<{ run: AssistantRunInfo | null }>().run;

    await waitUntil(async () => (await active())?.steps?.length === 1);
    const first = (await active())!;
    expect(first.runId).toBe(started.runId);
    expect(first.steps).toMatchObject([{ kind: 'tool', id: 'call-1', status: 'running' }]);

    const seen: Ev[] = [];
    const unsubscribe = runs.subscribe(started.runId, 0, (event) => seen.push(event as Ev));
    const firstStepSeq = seen.find((e) => e.type === 'step')!.seq as number;
    expect(firstStepSeq).toBeLessThanOrEqual(first.seq);

    gate1.resolve();
    await waitUntil(async () => (await active())?.steps?.length === 2);
    const second = (await active())!;
    expect(second.steps).toMatchObject([{ id: 'call-1', status: 'complete', output: 'plan' }, { id: 'call-2', status: 'running' }]);
    expect(second.seq).toBeGreaterThan(first.seq);

    gate2.resolve();
    const replay = await eventsOf(started.runId, firstStepSeq);
    unsubscribe?.();
    expect(replay.every((e) => e.seq > firstStepSeq)).toBe(true);
    const replayed = stepEvents(replay);
    expect(replayed.map((s) => `${s.id}:${(s as { status: string }).status}`)).toEqual(['call-1:complete', 'call-2:running', 'call-2:complete']);
    expect(replay.at(-1)!.type).toBe('complete');
  });

  it('AS18 a completed run saves its steps in order on the assistant message; a run without steps returns none', async () => {
    const withSteps = await runToEnd([thinking('Plan the lookup.'), toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: 'text' }), toolCall('call-2', 'running'), toolCall('call-2', 'error', { result: 'denied' })], { result: 'Partly done.' });
    const message = (await savedMessage(withSteps.conversationId))!;
    expect(message.steps!.map((s) => s.kind === 'tool' ? `${s.id}:${s.status}` : s.kind)).toEqual(['reasoning', 'call-1:complete', 'call-2:error']);
    const [row] = await query<{ steps: unknown }>("SELECT steps FROM ai_messages WHERE id = $1", [message.id]);
    expect(Array.isArray(row!.steps)).toBe(true);

    const without = await runToEnd([], { result: 'A plain answer.' });
    const plain = (await savedMessage(without.conversationId))!;
    expect(plain.content).toBe('A plain answer.');
    expect(plain.steps ?? []).toEqual([]);
    const [plainRow] = await query<{ steps: unknown }>('SELECT steps FROM ai_messages WHERE id = $1', [plain.id]);
    expect(plainRow!.steps).toBeNull();
  });

  it('AS19 a stopped run that saves its partial answer saves its steps too; a failed run saves no message', async () => {
    const started = await startRun([{ text: 'Partial answer' }, toolCall('call-1', 'running'), { untilCancelled: true }]);
    const active = async () => (await req('GET', '/api/assistant/runs/active', cookies.member)).json<{ run: AssistantRunInfo | null }>().run;
    await waitUntil(async () => (await active())?.steps?.length === 1);
    expect((await req('POST', `/api/assistant/runs/${started.runId}/stop`, cookies.member)).statusCode).toBe(202);
    await eventsOf(started.runId);
    const stopped = (await savedMessage(started.conversationId))!;
    expect(stopped.content).toBe('Partial answer');
    expect(stopped.steps).toMatchObject([{ kind: 'tool', id: 'call-1' }]);

    const failed = await runToEnd([toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: 'text' })], { failure: 'provider broke' });
    expect(failed.events.at(-1)!.type).toBe('error');
    expect(await savedMessage(failed.conversationId)).toBeUndefined();
  });

  it('AS21 steps never reach server logs, ai_runs, any table but ai_messages, or the admin conversation view', async () => {
    const logged: string[] = [];

    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => { logged.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')); }),
    );

    let finished: Awaited<ReturnType<typeof runToEnd>>;
    let failed: Awaited<ReturnType<typeof runToEnd>>;

    try {
      const items = [thinking('THOUGHT_MARK_s21'), toolCall('call-1', 'running', { args: { id: 'ARGS_MARK_s21' } }), toolCall('call-1', 'completed', { args: { id: 'ARGS_MARK_s21' }, result: 'RESULT_MARK_s21' })];
      finished = await runToEnd(items, { result: 'The answer.' });
      failed = await runToEnd(items, { failure: 'provider broke' });
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }

    const marks = /ARGS_MARK_s21|RESULT_MARK_s21|THOUGHT_MARK_s21/;
    expect(logged.length).toBeGreaterThan(0);
    expect(logged.join('\n')).not.toMatch(marks);

    // Positive control: the steps are in ai_messages.steps.
    const saved = await query<{ steps: unknown }>("SELECT steps FROM ai_messages WHERE conversation_id = $1 AND role = 'assistant'", [finished!.conversationId]);
    expect(JSON.stringify(saved)).toMatch(/RESULT_MARK_s21/);

    const tables = await query<{ table_name: string }>("SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' AND table_name <> 'ai_messages'");
    expect(tables.map((t) => t.table_name)).toContain('ai_runs');

    for (const { table_name } of tables) {
      const rows = await query<{ row: string }>(`SELECT row_to_json(t)::text AS row FROM "${table_name}" t`);
      expect(rows.map((r) => r.row).join('\n'), table_name).not.toMatch(marks);
    }

    for (const conversationId of [finished!.conversationId, failed!.conversationId]) {
      const view = await req('GET', `/api/admin/assistant/conversations/${conversationId}`, cookies.owner);
      expect(view.statusCode).toBe(200);
      expect(view.body).not.toMatch(marks);
      expect(view.body).not.toContain('"steps"');
    }

    const view = await req('GET', `/api/admin/assistant/conversations/${finished!.conversationId}`, cookies.owner);
    expect(view.body).toContain('The answer.');
  });
});
