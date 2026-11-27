/**
 * After a run is terminal, a progress callback the Cursor SDK still delivers
 * changes nothing: no timer, no text, no event, no progress write. Text,
 * thinking, tool-status and activity callbacks are one class. A progress write
 * that reaches the database late never changes a terminal row. PostgreSQL and
 * the runtime boundary are real; only the Cursor adapter is replaced.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssistantRunEvent } from '../../shared/contracts.js';
import type { RunAssistantInput } from './cursorRuntime.js';

function deferred<T>() {
  let resolve!: (value: T) => void;

  const promise = new Promise<T>((r) => {
    resolve = r;
  });

  return { promise, resolve };
}

const held = vi.hoisted(() => ({ input: null as null | RunAssistantInput, reply: null as null | ((text: string) => void) }));

vi.mock('./cursorRuntime.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./cursorRuntime.js')>()),
  runCursorAssistant: vi.fn(
    (input: RunAssistantInput) =>
      new Promise<string>((resolve) => {
        held.input = input;
        held.reply = resolve;
      }),
  ),
}));

const { setUpTestSchema } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const assistantStore = await import('./store.js');

const runs = await import('./runs.js');

const runStore = await import('./runStore.js');

const runtimePolicy = await import('./runtimePolicy.js');

const { query } = await import('../db/pool.js');

describe('late Cursor progress after the terminal state', () => {
  let teardownSchema: (() => Promise<void>) | undefined;
  let adminId: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    adminId = (await fixture.createUser({ email: `late-admin-${Date.now()}@test.local`, name: 'Late Admin', isAdmin: true })).id;
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, adminId);
  });

  afterAll(async () => {
    await teardownSchema?.();
  });

  async function completedRun() {
    const user = await fixture.createUser({ email: `late-${Date.now()}@test.local`, name: 'Late Tester', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'late', cursorAgentId: `agent-${Date.now()}`, model: 'auto' });

    const { runId } = await runs.startRun({
      user,
      conversation,
      message: 'Hello',
      runMode: 'ask',
      currentPath: null,
      space: null,
      pageId: null,
      selection: { runtime: 'cursor', revision: 1, apiKey: 'test-key' },
    });

    const events: AssistantRunEvent[] = [];
    const complete = deferred<void>();
    runs.subscribe(runId, 0, (event) => {
      events.push(event);

      if (event.type === 'complete') complete.resolve();
    });
    held.reply!('Answer');
    await complete.promise;

    return { runId, user, events, input: held.input! };
  }

  it('text, thinking, tool-status and activity callbacks after completion create no timer, append no text, emit no event and write nothing', async () => {
    const { runId, events, input } = await completedRun();
    const before = events.length;
    const timers = vi.spyOn(globalThis, 'setTimeout');

    try {
      input.onActivity?.();
      input.progress?.onTextDelta?.(' LATE_TEXT');
      input.progress?.onThinking?.('late thought');
      input.progress?.onTool?.('late_tool');
      expect(timers).not.toHaveBeenCalled();
    } finally {
      timers.mockRestore();
    }

    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(events.slice(before)).toEqual([]);

    const [row] = await query<{ status: string; text: string; step_status: string | null; step_label: string | null }>(
      'SELECT status, text, step_status, step_label FROM ai_runs WHERE id = $1',
      [runId],
    );

    expect(row).toMatchObject({ status: 'done', text: 'Answer' });
    expect(row!.step_label).not.toBe('late_tool');
    expect(row!.step_label).not.toBe('late thought');
  });

  it('a progress write that arrives after the terminal save leaves the terminal row unchanged', async () => {
    const { runId, user } = await completedRun();
    await runStore.dbPersistProgress(runId, user.id, { text: 'LATE_PROGRESS', stepStatus: 'tool', stepLabel: 'late_tool' });

    const [row] = await query<{ status: string; text: string; step_label: string | null }>('SELECT status, text, step_label FROM ai_runs WHERE id = $1', [
      runId,
    ]);

    expect(row).toMatchObject({ status: 'done', text: 'Answer' });
    expect(row!.step_label).not.toBe('late_tool');
  });
});
