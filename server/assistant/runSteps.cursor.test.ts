/**
 * Assistant run steps (ADR 0027) from a Cursor run, through the signed-in HTTP routes: how the Cursor stream maps to
 * `step` events (tool calls, reasoning, truncation), the caps, the 64-step limit and the order against text.
 *
 * Real PostgreSQL (per-file schema), the real routes via Fastify inject, the real RunManager and the real Cursor
 * adapter. Only the Cursor SDK is replaced (cursorSdk.testApp.ts). The snapshot, replay, saved steps and privacy
 * checks are in runSteps.cursorRun.test.ts.
 */
import { describe, expect, it, vi } from 'vitest';

// Text is batched for 3 s before it becomes a `delta` event: an event order that depends on the flush shows.
vi.hoisted(() => {
  process.env.ASSISTANT_DELTA_BATCH_MS = '3000';
});

vi.mock('@cursor/sdk', async () => (await import('./runSteps.cursorSdk.testApp.js')).cursorSdkModule);

// Writes ~/.cursor/cli-config.json: must never run from a test.
vi.mock('./cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));

import { lastOf, thinking, toolCall, useCursorStepsFixture } from './runSteps.cursor.testApp.js';

describe('run steps from a Cursor run (real PG, fastify inject, mocked Cursor SDK)', () => {
  const { runToEnd, savedMessage } = useCursorStepsFixture();

  it('AS07 one Cursor tool call is one step: running with the arguments as JSON text, then the same id complete with the result text', async () => {
    const { events, steps, conversationId } = await runToEnd(
      [toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: 'Quarterly plan: ship the invite flow.' })],
      { result: 'See the plan.' },
    );

    const tool = steps.filter((s) => s.kind === 'tool');
    expect(tool.map((s) => s.kind === 'tool' && s.status)).toEqual(['running', 'complete']);
    expect(new Set(tool.map((s) => s.id)).size).toBe(1);
    expect(tool[0]).toMatchObject({ kind: 'tool', name: 'sotai_read_page' });
    expect(JSON.parse((tool[0] as { input: string }).input)).toEqual({ id: 'page-7' });
    expect((tool[0] as { output?: string }).output).toBeUndefined();
    expect(tool[1]).toMatchObject({ output: 'Quarterly plan: ship the invite flow.' });
    expect(events.at(-1)!.type).toBe('complete');

    const saved = (await savedMessage(conversationId))!.steps!;
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'tool', id: tool[0]!.id, status: 'complete' });
  });

  it('AS07 a result that is not a string is stored as JSON text', async () => {
    const { steps } = await runToEnd([toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: { pages: [{ id: 'page-7', title: 'Plan' }] } })]);
    const done = lastOf(steps, steps[0]!.id) as { output: string };
    expect(JSON.parse(done.output)).toEqual({ pages: [{ id: 'page-7', title: 'Plan' }] });
  });

  it('AS08 a Cursor tool call that ends with status error ends as an error step', async () => {
    const { steps, conversationId } = await runToEnd([toolCall('call-1', 'running'), toolCall('call-1', 'error', { result: 'page not found' })]);
    expect(lastOf(steps, steps[0]!.id)).toMatchObject({ kind: 'tool', status: 'error' });
    expect((await savedMessage(conversationId))!.steps![0]).toMatchObject({ status: 'error' });
  });

  it('AS09 consecutive thinking events extend one reasoning step; a tool or text between them starts the next', async () => {
    const { steps, conversationId } = await runToEnd(
      [thinking('Let me '), thinking('check the page.'), toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: 'text' }), thinking('Now I can '), { text: 'Visible. ' }, thinking('answer.')],
      { result: 'Visible. ' },
    );

    const reasoning = steps.filter((s) => s.kind === 'reasoning');
    const ids = [...new Set(reasoning.map((s) => s.id))];
    expect(ids).toHaveLength(3);
    const finalText = ids.map((id) => (lastOf(steps, id) as { text: string }).text);
    expect(finalText[0]).toMatch(/^Let me\s*check the page\.$/);
    expect(finalText[1]).toMatch(/^Now I can\s*$/);
    expect(finalText[2]).toBe('answer.');

    const saved = (await savedMessage(conversationId))!.steps!;
    expect(saved.map((s) => s.kind)).toEqual(['reasoning', 'tool', 'reasoning', 'reasoning']);
    expect(saved.filter((s) => s.kind === 'reasoning').map((s) => s.id)).toEqual(ids);
  });

  it('AS10 the SDK\'s own truncated flags mark the step truncated; a step without them is not', async () => {
    const { steps } = await runToEnd([
      toolCall('call-1', 'running', { truncated: { args: true } }),
      toolCall('call-1', 'completed', { truncated: { args: true, result: true }, result: 'cut result' }),
      toolCall('call-2', 'running'),
      toolCall('call-2', 'completed', { result: 'whole result' }),
    ]);

    expect(lastOf(steps, 'call-1')).toMatchObject({ truncated: true });
    expect((lastOf(steps, 'call-2') as { truncated?: boolean }).truncated).toBeFalsy();
    expect(steps.find((s) => s.id === 'call-1')).toMatchObject({ truncated: true });
  });

  it('AS11 AS21 the answer holds no tool input, result or reasoning: not in the deltas, the complete event or the saved content', async () => {
    const { events, conversationId } = await runToEnd(
      [thinking('THOUGHT_MARK_c2d'), { text: 'The plan is ' }, toolCall('call-1', 'running', { args: { id: 'ARGS_MARK_7f3' } }), toolCall('call-1', 'completed', { args: { id: 'ARGS_MARK_7f3' }, result: 'RESULT_MARK_91c' }), { text: 'ready.' }],
      { result: 'The plan is ready.' },
    );

    const deltas = events.filter((e) => e.type === 'delta').map((e) => e.text).join('');
    expect(deltas).toBe('The plan is ready.');
    const complete = events.find((e) => e.type === 'complete')!;
    expect(complete.message.content).toBe('The plan is ready.');
    expect((await savedMessage(conversationId))!.content).toBe('The plan is ready.');
    expect(JSON.stringify(events.filter((e) => e.type === 'delta' || e.type === 'status'))).not.toMatch(/ARGS_MARK|RESULT_MARK|THOUGHT_MARK/);
  });

  it('AS12 an input over 4096 bytes, a result over 8192 and reasoning over 8192 are cut to the cap with truncated, never inside a character', async () => {
    const encoder = new TextEncoder();
    const bytes = (text: string) => encoder.encode(text).length;
    const intact = (text: string) => !text.includes('�') && new TextDecoder('utf-8', { fatal: true }).decode(encoder.encode(text)) === text;

    const { steps } = await runToEnd([
      toolCall('call-1', 'running', { args: { q: '€'.repeat(2000) } }),
      toolCall('call-1', 'completed', { args: { q: '€'.repeat(2000) }, result: '€'.repeat(5000) }),
      thinking('a' + '🦊'.repeat(3000)),
    ]);

    const tool = lastOf(steps, 'call-1') as { input: string; output: string; truncated?: boolean };
    expect(tool.truncated).toBe(true);
    expect(bytes(tool.input)).toBeLessThanOrEqual(4096);
    expect(bytes(tool.input)).toBeGreaterThanOrEqual(4096 - 3);
    expect(intact(tool.input)).toBe(true);
    expect(bytes(tool.output)).toBeLessThanOrEqual(8192);
    expect(bytes(tool.output)).toBeGreaterThanOrEqual(8192 - 3);
    expect(intact(tool.output)).toBe(true);
    const reasoning = steps.filter((s) => s.kind === 'reasoning').at(-1) as { text: string; truncated?: boolean };
    expect(reasoning.truncated).toBe(true);
    expect(bytes(reasoning.text)).toBeLessThanOrEqual(8192);
    expect(bytes(reasoning.text)).toBeGreaterThanOrEqual(8192 - 3);
    expect(intact(reasoning.text)).toBe(true);
  });

  it('AS12 a result of exactly 8192 bytes is kept whole and not marked truncated', async () => {
    const { steps } = await runToEnd([toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: 'x'.repeat(8192) })]);
    const tool = lastOf(steps, 'call-1') as { output: string; truncated?: boolean };
    expect(tool.output).toBe('x'.repeat(8192));
    expect(tool.truncated).toBeFalsy();
  });

  it('AS13 the 65th step of a run is neither recorded nor emitted, while later updates of the first 64 still apply', async () => {
    const ids = Array.from({ length: 70 }, (_, i) => `call-${String(i + 1).padStart(2, '0')}`);

    const { events, steps, conversationId } = await runToEnd([
      ...ids.map((id) => toolCall(id, 'running')),
      toolCall('call-01', 'completed', { result: 'late result' }),
      toolCall('call-70', 'completed', { result: 'ignored' }),
    ]);

    expect([...new Set(steps.map((s) => s.id))]).toEqual(ids.slice(0, 64));
    expect(lastOf(steps, 'call-01')).toMatchObject({ status: 'complete', output: 'late result' });
    expect(events.at(-1)!.type).toBe('complete');
    const saved = (await savedMessage(conversationId))!.steps!;
    expect(saved.map((s) => s.id)).toEqual(ids.slice(0, 64));
    expect(saved[0]).toMatchObject({ status: 'complete', output: 'late result' });
  });

  it('AS14 text that came before a tool reaches the client before that tool\'s step event', async () => {
    const { events } = await runToEnd(
      [{ text: 'Before the tool. ' }, toolCall('call-1', 'running'), toolCall('call-1', 'completed', { result: 'text' }), { text: 'After.' }],
      { result: 'Before the tool. After.' },
    );

    const firstDelta = events.findIndex((e) => e.type === 'delta');
    const firstStep = events.findIndex((e) => e.type === 'step');
    expect(firstDelta).toBeGreaterThanOrEqual(0);
    expect(firstStep).toBeGreaterThan(firstDelta);
    expect(events.find((e) => e.type === 'delta')!.text).toBe('Before the tool. ');
    const seqs = events.map((e) => e.seq as number);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
  });
});
