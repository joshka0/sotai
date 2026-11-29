/**
 * Tool-use IDs are unique for the whole turn, not only within one response
 * (docs/design/assistant-bedrock.md, failure-list case L05): a response that
 * reuses an ID of an earlier response of the same turn is a protocol failure,
 * and the reused call never reaches a tool. AWS, the tools and the context
 * builder are replaced by the test; the adapter runs unchanged.
 */
import { describe, expect, it, vi } from 'vitest';
import type { ConverseStreamOutput } from '@aws-sdk/client-bedrock-runtime';
import type { User } from '../../../shared/contracts.js';
import { RunWrites } from '../../db/runWrites.js';

const fake = vi.hoisted(() => ({
  responses: [] as ConverseStreamOutput[][],
  toolCalls: [] as Array<{ name: string; input: unknown }>,
}));

vi.mock('./environment.js', () => ({
  bedrockClient: () => ({
    send: async () => {
      const events = fake.responses.shift() ?? [];

      return { stream: (async function* () { yield* events; })() };
    },
  }),
}));

vi.mock('../../auth/store.js', () => ({ findUserById: async (id: string) => ({ id, disabled: false }) }));

vi.mock('../context.js', () => ({
  buildAssistantContext: async () => ({ context: {} }),
  assistantPromptSections: () => [{ role: 'instruction', text: 'rules' }, { role: 'navigation', text: 'nav' }],
}));

vi.mock('../tools.js', () => ({
  openAssistantTools: async () => ({
    definitions: [{ name: 'sotai_read_page', description: 'Read a page', inputSchema: { type: 'object' } }],
    call: async (name: string, input: unknown) => {
      fake.toolCalls.push({ name, input });

      return { text: 'page text', isError: false };
    },
    close: async () => {},
  }),
}));

const { runBedrockAssistant } = await import('./turn.js');

function toolResponse(toolUseId: string): ConverseStreamOutput[] {
  return [
    { messageStart: { role: 'assistant' } },
    { contentBlockStart: { contentBlockIndex: 0, start: { toolUse: { toolUseId, name: 'sotai_read_page' } } } },
    { contentBlockDelta: { contentBlockIndex: 0, delta: { toolUse: { input: '{"id":"page-1"}' } } } },
    { contentBlockStop: { contentBlockIndex: 0 } },
    { messageStop: { stopReason: 'tool_use' } },
    { metadata: { usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 }, metrics: { latencyMs: 1 } } },
  ] as ConverseStreamOutput[];
}

describe('Bedrock turn: tool-use IDs', () => {
  it('a later response that reuses an earlier tool-use ID fails as a protocol error before the tool runs again', async () => {
    fake.responses = [toolResponse('repeat'), toolResponse('repeat')];
    fake.toolCalls = [];

    const turn = {
      writes: new RunWrites(),
      runId: 'run-1',
      user: { id: '00000000-0000-4000-8000-000000000001' } as User,
      conversation: { id: 'conversation-1' } as never,
      message: 'Question',
      currentPath: null,
      space: null,
      pageId: null,
      runMode: 'ask' as const,
      publicSpace: null,
      signal: new AbortController().signal,
      progress: { onTextDelta: () => {}, onTool: () => {}, onThinking: () => {}, onStep: () => {} },
      onActivity: () => {},
    };

    const selection = { runtime: 'bedrock' as const, revision: 1, modelId: 'model' as never, region: 'eu-west-1', endpoint: null };

    await expect(runBedrockAssistant(turn, selection)).rejects.toMatchObject({ reason: 'protocol' });
    expect(fake.toolCalls).toHaveLength(1);
  });
});
