/**
 * Assistant run steps (ADR 0027) from a Bedrock run: the `step` events and the saved steps of a real RunManager run
 * through the real Bedrock adapter, and the requests the adapter sends. Real PostgreSQL (per-file schema). Replaced:
 * the AWS client (it records each request and streams scripted ConverseStream events), the tool handle (scripted
 * results) and the context builder. The e2e/assistant-bedrock gate checks the same contract against a signed
 * HTTP/2 simulator.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConverseStreamOutput } from '@aws-sdk/client-bedrock-runtime';
import type { AssistantRunEvent, AssistantStep, User } from '../../shared/contracts.js';

const fake = vi.hoisted(() => ({
  replies: [] as ConverseStreamOutput[][],
  requests: [] as Array<Record<string, unknown>>,
  toolResults: [] as Array<{ text: string; isError: boolean }>,
}));

vi.mock('./bedrock/environment.js', () => ({
  bedrockClient: () => ({
    send: async (command: { input: Record<string, unknown> }) => {
      fake.requests.push(JSON.parse(JSON.stringify(command.input)) as Record<string, unknown>);
      const events = fake.replies.shift() ?? [];

      return { stream: (async function* () { yield* events; })() };
    },
  }),
}));

vi.mock('./context.js', () => ({
  buildAssistantContext: async () => ({ context: {} }),
  assistantPromptSections: () => [{ role: 'instruction', text: 'rules' }, { role: 'navigation', text: 'nav' }],
}));

vi.mock('./tools.js', () => ({
  openAssistantTools: async () => ({
    definitions: [
      { name: 'sotai_read_page', description: 'Read a page', inputSchema: { type: 'object' } },
      { name: 'sotai_update_page', description: 'Update a page', inputSchema: { type: 'object' } },
    ],
    call: async () => fake.toolResults.shift() ?? { text: 'page text', isError: false },
    close: async () => {},
  }),
}));

const { setUpTestSchema } = await import('../db/testSchema.js');

const authStore = await import('../fixture.js');

const assistantStore = await import('./store.js');

const runtimePolicy = await import('./runtimePolicy.js');

const runs = await import('./runs.js');

const { BEDROCK_MODELS } = await import('../../shared/assistantRuntime.js');

const begin = (): ConverseStreamOutput => ({ messageStart: { role: 'assistant' } });

const stop = (stopReason: string): ConverseStreamOutput => ({ messageStop: { stopReason } }) as ConverseStreamOutput;

const usage = (): ConverseStreamOutput => ({ metadata: { usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 }, metrics: { latencyMs: 1 } } }) as ConverseStreamOutput;

const blockEnd = (contentBlockIndex: number): ConverseStreamOutput => ({ contentBlockStop: { contentBlockIndex } });

const text = (value: string, contentBlockIndex = 0): ConverseStreamOutput[] => [
  { contentBlockDelta: { contentBlockIndex, delta: { text: value } } } as ConverseStreamOutput,
  blockEnd(contentBlockIndex),
];

const reasoning = (value: string, contentBlockIndex: number, signature = 'sig-1'): ConverseStreamOutput[] => [
  { contentBlockDelta: { contentBlockIndex, delta: { reasoningContent: { text: value } } } } as ConverseStreamOutput,
  { contentBlockDelta: { contentBlockIndex, delta: { reasoningContent: { signature } } } } as ConverseStreamOutput,
  blockEnd(contentBlockIndex),
];

const redacted = (contentBlockIndex: number): ConverseStreamOutput[] => [
  { contentBlockDelta: { contentBlockIndex, delta: { reasoningContent: { redactedContent: new Uint8Array([1, 2, 3]) } } } } as ConverseStreamOutput,
  blockEnd(contentBlockIndex),
];

const tool = (toolUseId: string, input: string, contentBlockIndex: number, name = 'sotai_read_page'): ConverseStreamOutput[] => [
  { contentBlockStart: { contentBlockIndex, start: { toolUse: { toolUseId, name } } } } as ConverseStreamOutput,
  { contentBlockDelta: { contentBlockIndex, delta: { toolUse: { input } } } } as ConverseStreamOutput,
  blockEnd(contentBlockIndex),
];

const toolTurn = (...blocks: ConverseStreamOutput[][]): ConverseStreamOutput[] => [begin(), ...blocks.flat(), stop('tool_use'), usage()];

const answerTurn = (value = 'Final answer.'): ConverseStreamOutput[] => [begin(), ...text(value), stop('end_turn'), usage()];

describe('run steps from a Bedrock run (real PG and RunManager, mocked AWS client and tools)', () => {
  let teardownSchema: (() => Promise<void>) | undefined;
  let adminId: string;
  let revision: number;
  let user: User;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const admin = await authStore.createUser({ email: `bedrock-steps-admin-${Date.now()}@test.local`, name: 'Bedrock Steps Admin', isAdmin: true });
    adminId = admin.id;
    revision = (await runtimePolicy.savePolicy({ runtime: 'bedrock', bedrockModelId: BEDROCK_MODELS[0].id }, adminId)).revision;
    user = await authStore.createUser({ email: `bedrock-steps-${Date.now()}@test.local`, name: 'Bedrock Steps Tester', isAdmin: false });
  });

  afterAll(async () => {
    await teardownSchema?.();
  });

  beforeEach(() => {
    fake.replies = [];
    fake.requests = [];
    fake.toolResults = [];
  });

  async function run(replies: ConverseStreamOutput[][], runMode: 'ask' | 'agent' = 'ask') {
    fake.replies = replies;
    const conversation = await assistantStore.insertConversation({ userId: user.id, title: 'Steps', runtime: 'bedrock', cursorAgentId: null, model: BEDROCK_MODELS[0].id });

    const { runId } = await runs.startRun({
      user, conversation, message: 'Where is the invite flow?', runMode, currentPath: null, space: null, pageId: null,
      selection: { runtime: 'bedrock', revision, modelId: BEDROCK_MODELS[0].id, region: 'eu-west-1', endpoint: null },
    });

    const events: AssistantRunEvent[] = [];
    runs.subscribe(runId, 0, (event) => events.push(event));
    await vi.waitFor(() => expect(events.some((e) => e.type === 'complete' || e.type === 'error' || e.type === 'stopped')).toBe(true), { timeout: 8000 });
    const steps = events.flatMap((e) => (e.type === 'step' ? [e.step] : []));
    const saved = (await assistantStore.listMessages(conversation.id)).filter((m) => m.role === 'assistant');

    return { events, steps, savedSteps: saved.at(-1)?.steps ?? null, savedContent: saved.at(-1)?.content };
  }

  const lastOf = (steps: AssistantStep[], id: string) => steps.filter((s) => s.id === id).at(-1)!;

  it('AS01 a tool call is a running step with the input JSON, then the same id complete with the result text', async () => {
    fake.toolResults = [{ text: 'Quarterly plan: ship the invite flow.', isError: false }];
    const { steps, events, savedSteps } = await run([toolTurn(tool('toolu-1', '{"id":"page-7"}', 0)), answerTurn()]);
    const tools = steps.filter((s) => s.kind === 'tool');
    expect(tools.map((s) => s.kind === 'tool' && s.status)).toEqual(['running', 'complete']);
    expect(new Set(tools.map((s) => s.id)).size).toBe(1);
    expect(tools[0]).toMatchObject({ name: 'sotai_read_page' });
    expect(JSON.parse((tools[0] as { input: string }).input)).toEqual({ id: 'page-7' });
    expect(tools[1]).toMatchObject({ output: 'Quarterly plan: ship the invite flow.' });
    expect(events.at(-1)!.type).toBe('complete');
    expect(savedSteps).toHaveLength(1);
    expect(savedSteps![0]).toMatchObject({ kind: 'tool', id: tools[0]!.id, status: 'complete' });
  });

  it('AS02 a tool result with isError ends the step as error, with the error text as its output', async () => {
    fake.toolResults = [{ text: 'page not found', isError: true }];
    const { steps } = await run([toolTurn(tool('toolu-1', '{"id":"missing"}', 0)), answerTurn()]);
    expect(lastOf(steps, steps[0]!.id)).toMatchObject({ kind: 'tool', status: 'error', output: 'page not found' });
  });

  it('AS03 two tool calls in one response are two steps with distinct ids, in call order', async () => {
    fake.toolResults = [{ text: 'first result', isError: false }, { text: 'second result', isError: false }];
    const { steps, savedSteps } = await run([toolTurn(tool('toolu-a', '{"id":"page-1"}', 0), tool('toolu-b', '{"id":"page-2"}', 1)), answerTurn()]);
    const order = [...new Set(steps.map((s) => s.id))];
    expect(order).toHaveLength(2);
    expect(lastOf(steps, order[0]!)).toMatchObject({ input: '{"id":"page-1"}', output: 'first result' });
    expect(lastOf(steps, order[1]!)).toMatchObject({ input: '{"id":"page-2"}', output: 'second result' });
    expect(savedSteps!.map((s) => s.id)).toEqual(order);
  });

  it('AS04 AS06 agent mode: the reasoning block is one reasoning step before the tool steps, the request asks for summarized thinking, and the signed reasoning goes back', async () => {
    const { steps, savedSteps } = await run(
      [toolTurn(reasoning('The invite flow lives in Settings.', 0, 'sig-abc'), tool('toolu-1', '{"id":"page-7"}', 1)), answerTurn()],
      'agent',
    );

    const reasoningSteps = steps.filter((s) => s.kind === 'reasoning');
    expect(new Set(reasoningSteps.map((s) => s.id)).size).toBe(1);
    expect(lastOf(steps, reasoningSteps[0]!.id)).toMatchObject({ text: 'The invite flow lives in Settings.' });
    expect(steps.findIndex((s) => s.kind === 'reasoning')).toBeLessThan(steps.findIndex((s) => s.kind === 'tool'));
    expect(savedSteps!.map((s) => s.kind)).toEqual(['reasoning', 'tool']);

    expect(fake.requests).toHaveLength(2);

    for (const request of fake.requests) expect(request.additionalModelRequestFields).toEqual({ thinking: { type: 'adaptive', display: 'summarized' } });
    const assistantTurn = (fake.requests[1]!.messages as Array<{ role: string; content: Array<Record<string, any>> }>).find((m) => m.role === 'assistant')!; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(assistantTurn.content.find((c) => c.reasoningContent)!.reasoningContent).toEqual({ reasoningText: { text: 'The invite flow lives in Settings.', signature: 'sig-abc' } });
  });

  it('AS04 AS06 Ask mode: a reasoning block makes no step and the request carries no thinking field', async () => {
    const { steps, savedSteps } = await run([toolTurn(reasoning('Ask mode thought.', 0), tool('toolu-1', '{"id":"page-7"}', 1)), answerTurn()], 'ask');
    expect(steps.filter((s) => s.kind === 'reasoning')).toEqual([]);
    expect(savedSteps!.map((s) => s.kind)).toEqual(['tool']);

    for (const request of fake.requests) {
      expect(JSON.stringify(request)).not.toContain('thinking');
      expect(request.additionalModelRequestFields).toBeUndefined();
    }
  });

  it('AS05 a redacted reasoning block, or one with empty text, makes no reasoning step', async () => {
    const { steps } = await run([toolTurn(redacted(0), reasoning('', 1), tool('toolu-1', '{"id":"page-7"}', 2)), answerTurn()], 'agent');
    expect(steps.filter((s) => s.kind === 'reasoning')).toEqual([]);
    expect(steps.some((s) => s.kind === 'tool')).toBe(true);
  });

  it('AS11 the answer holds no tool input, result or reasoning', async () => {
    fake.toolResults = [{ text: 'RESULT_MARK_91c', isError: false }];
    const { events, savedContent } = await run([toolTurn(text('Looking. ', 0), reasoning('THOUGHT_MARK_c2d', 1), tool('toolu-1', '{"id":"ARGS_MARK_7f3"}', 2)), answerTurn('The plan is ready.')], 'agent');
    const delta = events.flatMap((e) => (e.type === 'delta' ? [e.text] : [])).join('');
    expect(delta).toBe('Looking. The plan is ready.');
    expect(JSON.stringify(events.filter((e) => e.type === 'delta' || e.type === 'status'))).not.toMatch(/ARGS_MARK|RESULT_MARK|THOUGHT_MARK/);
    expect(savedContent).toBe('The plan is ready.');
  });

  it('AS12 a tool input over 4096 bytes, a result over 8192 and reasoning over 8192 are cut to the cap with truncated, never inside a character', async () => {
    const encoder = new TextEncoder();
    const bytes = (value: string) => encoder.encode(value).length;
    const intact = (value: string) => !value.includes('�') && new TextDecoder('utf-8', { fatal: true }).decode(encoder.encode(value)) === value;
    fake.toolResults = [{ text: '€'.repeat(5000), isError: false }];
    const { steps, savedSteps } = await run([toolTurn(reasoning('a' + '🦊'.repeat(3000), 0), tool('toolu-1', JSON.stringify({ q: '€'.repeat(2000) }), 1)), answerTurn()], 'agent');
    const toolStep = lastOf(steps, 'toolu-1') as { input: string; output: string; truncated?: boolean };
    expect(toolStep.truncated).toBe(true);
    expect(bytes(toolStep.input)).toBeLessThanOrEqual(4096);
    expect(bytes(toolStep.input)).toBeGreaterThanOrEqual(4096 - 3);
    expect(intact(toolStep.input)).toBe(true);
    expect(bytes(toolStep.output)).toBeLessThanOrEqual(8192);
    expect(bytes(toolStep.output)).toBeGreaterThanOrEqual(8192 - 3);
    expect(intact(toolStep.output)).toBe(true);
    const thought = steps.filter((s) => s.kind === 'reasoning').at(-1) as { text: string; truncated?: boolean };
    expect(thought.truncated).toBe(true);
    expect(bytes(thought.text)).toBeLessThanOrEqual(8192);
    expect(bytes(thought.text)).toBeGreaterThanOrEqual(8192 - 3);
    expect(intact(thought.text)).toBe(true);
    expect(savedSteps!.find((s) => s.kind === 'reasoning')).toMatchObject({ truncated: true });
  });
});
