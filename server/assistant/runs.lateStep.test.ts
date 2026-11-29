/**
 * Run steps (ADR 0027) follow the rule of every progress callback: once the execution has closed, a step the
 * provider SDK still delivers changes nothing (no event, no saved step). It closes on completion, on Stop and on user
 * removal. A step that arrives while the run is open is delivered (positive control). PostgreSQL and the runtime
 * boundary are real; only the Cursor adapter is replaced.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AssistantRunEvent, AssistantStep } from '../../shared/contracts.js';
import type { RunAssistantInput } from './cursorRuntime.js';

const held = vi.hoisted(() => ({ input: null as null | RunAssistantInput, reply: null as null | ((text: string) => void), fail: null as null | ((error: unknown) => void) }));

vi.mock('./cursorRuntime.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./cursorRuntime.js')>()),
  runCursorAssistant: vi.fn((input: RunAssistantInput) => new Promise<string>((resolve, reject) => {
    held.input = input;
    held.reply = resolve;
    held.fail = reject;
    input.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  })),
}));

const { setUpTestSchema } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const assistantStore = await import('./store.js');

const runs = await import('./runs.js');

const runtimePolicy = await import('./runtimePolicy.js');

const { query } = await import('../db/pool.js');

const step = (id: string, status: 'running' | 'complete' = 'running'): AssistantStep => ({ kind: 'tool', id, name: 'sotai_read_page', status, input: '{"id":"page-7"}' });

describe('a step after the execution closed', () => {
  let teardownSchema: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const admin = await fixture.createUser({ email: `late-step-admin-${Date.now()}@test.local`, name: 'Late Step Admin', isAdmin: true });
    await runtimePolicy.savePolicy({ runtime: 'cursor' }, admin.id);
  });

  afterAll(async () => {
    await teardownSchema?.();
  });

  async function startRun() {
    const user = await fixture.createUser({ email: `late-step-${Date.now()}-${Math.random()}@test.local`, name: 'Late Step Tester', isAdmin: false });
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'late step', cursorAgentId: `agent-${Date.now()}-${Math.random()}`, model: 'auto' });

    const { runId } = await runs.startRun({
      user, conversation, message: 'Hello', runMode: 'ask', currentPath: null, space: null, pageId: null,
      selection: { runtime: 'cursor', revision: 1, apiKey: 'test-key' },
    });

    const events: AssistantRunEvent[] = [];
    runs.subscribe(runId, 0, (event) => events.push(event));

    return { runId, user, conversation, events, input: held.input! };
  }

  const stepIds = (events: AssistantRunEvent[]) => events.flatMap((e) => (e.type === 'step' ? [e.step.id] : []));

  const savedSteps = async (conversationId: string) =>
    (await query<{ steps: AssistantStep[] | null }>("SELECT steps FROM ai_messages WHERE conversation_id = $1 AND role = 'assistant'", [conversationId])).flatMap((r) => r.steps ?? []);

  it('AS16 a step during the run is delivered; one after completion emits no event and saves nothing', async () => {
    const { events, input, conversation } = await startRun();
    input.progress?.onStep?.(step('during'));
    await vi.waitFor(() => expect(stepIds(events)).toEqual(['during']));

    held.reply!('Answer');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'complete')).toBe(true));
    const before = events.length;
    input.progress?.onStep?.(step('late-after-complete'));
    input.progress?.onStep?.(step('during', 'complete'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(events.slice(before)).toEqual([]);
    expect((await savedSteps(conversation.id)).map((s) => s.id)).toEqual(['during']);
    expect((await savedSteps(conversation.id))[0]).toMatchObject({ status: 'running' });
  });

  it('AS16 a step after Stop emits no event and saves no step', async () => {
    const { runId, user, events, input, conversation } = await startRun();
    input.progress?.onTextDelta?.('Partial');
    input.progress?.onStep?.(step('before-stop'));
    expect(await runs.stop(runId, user.id)).toBe(true);
    await vi.waitFor(() => expect(events.some((e) => e.type === 'stopped')).toBe(true));
    const before = events.length;
    input.progress?.onStep?.(step('after-stop'));
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(events.slice(before)).toEqual([]);
    expect((await savedSteps(conversation.id)).map((s) => s.id)).toEqual(['before-stop']);
  });

  it('AS20 after the user is removed no step reaches a subscriber and nothing is saved', async () => {
    const { user, events, input, conversation } = await startRun();
    input.progress?.onStep?.(step('before-removal'));
    await vi.waitFor(() => expect(stepIds(events)).toEqual(['before-removal']));

    const removal = runs.cancelRemovedUserRuns(user.id);
    input.progress?.onStep?.(step('during-removal'));
    held.reply!('An answer that must not be stored.');
    await removal.catch(() => undefined);
    input.progress?.onStep?.(step('after-removal'));
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(stepIds(events)).toEqual(['before-removal']);
    expect(events.at(-1)!.type).toBe('stopped');
    expect(await query("SELECT 1 FROM ai_messages WHERE conversation_id = $1 AND role = 'assistant'", [conversation.id])).toHaveLength(0);
  });

  it('AS20 the fence refuses the answer and its steps of a disabled owner, and the run ends without content', async () => {
    const { runId, user, events, input, conversation } = await startRun();
    input.progress?.onStep?.(step('before-disable'));
    await query('UPDATE users SET disabled = true WHERE id = $1', [user.id]);
    held.reply!('An answer that must not be stored.');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'error' || e.type === 'stopped' || e.type === 'complete')).toBe(true));
    expect(events.some((e) => e.type === 'complete')).toBe(false);
    expect(await query("SELECT 1 FROM ai_messages WHERE conversation_id = $1 AND role = 'assistant'", [conversation.id])).toHaveLength(0);
    const [row] = await query<{ status: string; text: string; message_id: string | null }>('SELECT status, text, message_id FROM ai_runs WHERE id = $1', [runId]);
    expect(row).toMatchObject({ text: '', message_id: null });
  });
});
