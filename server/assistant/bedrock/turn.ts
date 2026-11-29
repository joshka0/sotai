/**
 * Bedrock adapter: one Ask or Agent turn as a bounded client-side loop over AWS
 * `ConverseStream` (docs/design/assistant-bedrock.md, "Proposed ConverseStream
 * cycle"). Sotai executes the tools; AWS never sees the MCP server.
 *
 * Every turn starts from fresh authorized context and the current question
 * only: earlier answers and tool results are never replayed (operator
 * decision D4). Instructions go to the system role; navigation metadata, the
 * question and every tool result go to user-role messages.
 *
 * Before each model request and each tool call the run is checked: the abort
 * signal (Stop, Off, a runtime change, a deadline) and the user's own state.
 * The check and the send happen in one synchronous step. Tool calls of one
 * response run in order, after the whole response has been validated; none is
 * retried and no turn is replayed.
 */
import { ConverseStreamCommand, type ContentBlock, type Message, type SystemContentBlock, type Tool } from '@aws-sdk/client-bedrock-runtime';
import { findUserById } from '../../auth/store.js';
import { assistantPromptSections, buildAssistantContext } from '../context.js';
import type { RuntimeSelection, RuntimeTurn } from '../runtime.js';
import { AssistantProviderError, AssistantRunCancelledError, raceAbort } from '../runtimeErrors.js';
import { openAssistantTools, type AssistantToolHandle } from '../tools.js';
import { stepText } from '../steps.js';
import { assertRequestSize, TurnBudget } from './budget.js';
import { bedrockClient } from './environment.js';
import { classifyBedrockError, recordRequestOutcome } from './failures.js';
import { ResponseAssembler, type AssembledResponse, type ResponseBlock } from './stream.js';

type BedrockSelection = Extract<RuntimeSelection, { runtime: 'bedrock' }>;

type ToolCall = { toolUseId: string; name: string; input: Record<string, unknown> };

const protocol = (detail: string) => new AssistantProviderError('protocol', detail);

/** The user is still enabled and the run is still wanted. Throws AssistantRunCancelledError otherwise. */
async function checkpoint(turn: RuntimeTurn): Promise<void> {
  const user = await raceAbort(() => findUserById(turn.user.id), turn.signal);

  if (turn.signal.aborted || !user || user.disabled) throw new AssistantRunCancelledError();
}

/** The validated tool requests of one response. A tool-use ID is unique for the whole turn: `seenIds` holds every ID of the turn so far. */
function toolCalls(response: AssembledResponse, offered: ReadonlySet<string>, seenIds: Set<string>): ToolCall[] {
  const calls: ToolCall[] = [];

  for (const block of response.blocks) {
    if (block.kind !== 'tool') continue;

    if (seenIds.has(block.toolUseId)) throw protocol('duplicate tool use ID');
    seenIds.add(block.toolUseId);

    if (!offered.has(block.name)) throw protocol('tool not offered');
    let input: unknown;

    try {
      input = block.input === '' ? {} : JSON.parse(block.input);
    } catch {
      throw protocol('tool input is not JSON');
    }

    if (typeof input !== 'object' || input === null || Array.isArray(input)) throw protocol('tool input is not an object');
    calls.push({ toolUseId: block.toolUseId, name: block.name, input: input as Record<string, unknown> });
  }

  return calls;
}

/** The assistant message to send back with the tool results: its text, its signed reasoning and its tool requests. */
function assistantContent(blocks: ResponseBlock[], calls: ToolCall[]): ContentBlock[] {
  const content: ContentBlock[] = [];

  for (const block of blocks) {
    if (block.kind === 'text' && block.text) content.push({ text: block.text });

    if (block.kind === 'reasoning' && block.redacted) content.push({ reasoningContent: { redactedContent: block.redacted } });
    else if (block.kind === 'reasoning' && block.signature) content.push({ reasoningContent: { reasoningText: { text: block.text, signature: block.signature } } });
  }

  for (const call of calls) content.push({ toolUse: { toolUseId: call.toolUseId, name: call.name, input: call.input as never } });

  return content;
}

/** `requestIndex` numbers this run's model requests, so that each reasoning step gets an id of its own. */
async function streamResponse(turn: RuntimeTurn, selection: BedrockSelection, input: ConverseStreamCommand['input'], requestIndex: number): Promise<AssembledResponse> {
  const request = new AbortController();
  const abort = () => request.abort();
  turn.signal.addEventListener('abort', abort, { once: true });

  try {
    const output = await raceAbort(() => bedrockClient(selection).send(new ConverseStreamCommand(input), { abortSignal: request.signal }), turn.signal).catch((error: unknown) => {
      const failure = classifyBedrockError(error, 'request');

      if (failure instanceof AssistantProviderError) recordRequestOutcome(selection.revision, failure.reason);
      throw failure;
    });

    recordRequestOutcome(selection.revision, 'ready');

    if (!output.stream) throw protocol('no response stream');

    const assembler = new ResponseAssembler({
      onText: (text) => turn.progress.onTextDelta(text),
      onReasoning: () => turn.progress.onThinking(),
      // Only agent mode asks for reasoning text (ADR 0027); Ask mode shows none, whatever the model returns.
      onReasoningBlock: (index, text) => {
        if (turn.runMode === 'agent') turn.progress.onStep({ kind: 'reasoning', id: `reasoning-${requestIndex}-${index}`, text });
      },
    });

    const events = output.stream[Symbol.asyncIterator]();

    for (;;) {
      const next = await raceAbort(() => events.next(), turn.signal).catch((error: unknown) => {
        throw classifyBedrockError(error, 'stream');
      });

      if (next.done) break;
      turn.onActivity();
      assembler.accept(next.value);
    }

    return assembler.finish();
  } finally {
    turn.signal.removeEventListener('abort', abort);
    // Closes a stream that is still open after a failure; a no-op after a complete response.
    request.abort();
  }
}

async function runTools(turn: RuntimeTurn, tools: AssistantToolHandle, calls: ToolCall[]): Promise<ContentBlock[]> {
  const results: ContentBlock[] = [];

  for (const call of calls) {
    await checkpoint(turn);
    turn.progress.onTool(call.name);
    const step = { kind: 'tool', id: call.toolUseId, name: call.name, input: stepText(call.input) } as const;
    turn.progress.onStep({ ...step, status: 'running' });
    turn.onActivity();
    const result = await tools.call(call.name, call.input);
    turn.onActivity();
    turn.progress.onStep({ ...step, status: result.isError ? 'error' : 'complete', output: result.text });
    results.push({ toolResult: { toolUseId: call.toolUseId, content: [{ text: result.text || '(empty result)' }], status: result.isError ? 'error' : 'success' } });
  }

  return results;
}

export async function runBedrockAssistant(turn: RuntimeTurn, selection: BedrockSelection): Promise<string> {
  const context = { runId: turn.runId, conversationId: turn.conversation.id, space: turn.space, pageId: turn.pageId, publicSpace: turn.publicSpace, signal: turn.signal, writes: turn.writes };
  const tools = await raceAbort(() => openAssistantTools(turn.user, turn.runMode, context), turn.signal, (late) => late.close());

  try {
    const { context: prompt } = await raceAbort(() => buildAssistantContext({ user: turn.user, runMode: turn.runMode, currentPath: turn.currentPath, space: turn.space, pageId: turn.pageId, publicSpace: turn.publicSpace }), turn.signal);
    const offered = new Set(tools.definitions.map((tool) => tool.name));
    const sections = assistantPromptSections(prompt, turn.runMode);
    const system: SystemContentBlock[] = [{ text: sections.filter((s) => s.role === 'instruction').map((s) => s.text).join('\n\n') }];
    const navigation = sections.filter((s) => s.role === 'navigation').map((s) => s.text).join('\n\n');
    const messages: Message[] = [{ role: 'user', content: [{ text: navigation }, { text: turn.message }] }];

    const toolConfig = {
      // Bedrock refuses an empty description: a tool without one is sent without the field.
      tools: tools.definitions.map((tool): Tool => ({ toolSpec: { name: tool.name, ...(tool.description ? { description: tool.description } : {}), inputSchema: { json: tool.inputSchema as never } } })),
    };

    const budget = new TurnBudget();
    const seenIds = new Set<string>();
    // Haiku 5.5 always thinks; agent mode asks for the summarized text, which the panel shows (ADR 0027).
    const thinking = turn.runMode === 'agent' ? { additionalModelRequestFields: { thinking: { type: 'adaptive', display: 'summarized' } } } : {};

    for (let request = 0; ; request++) {
      const maxTokens = budget.reserveRequest();
      const body = { system, messages, toolConfig, inferenceConfig: { maxTokens }, ...thinking };
      assertRequestSize(body);
      await checkpoint(turn);
      const response = await streamResponse(turn, selection, { modelId: selection.modelId, ...body }, request);
      budget.settle(maxTokens, response.usage);
      const calls = toolCalls(response, offered, seenIds);

      if (response.stopReason === 'end_turn' || response.stopReason === 'stop_sequence') {
        if (calls.length) throw protocol('tool requests without a tool_use stop');
        const answer = response.blocks.flatMap((block) => (block.kind === 'text' ? [block.text] : [])).join('').trim();

        if (!answer) throw protocol('empty final answer');

        return answer;
      }

      if (response.stopReason === 'max_tokens' || response.stopReason === 'model_context_window_exceeded') throw new AssistantProviderError('limit', response.stopReason);

      if (response.stopReason !== 'tool_use') throw protocol('stop reason');

      if (!calls.length) throw protocol('tool_use stop without tool requests');
      budget.addToolCalls(calls.length);
      messages.push({ role: 'assistant', content: assistantContent(response.blocks, calls) });
      messages.push({ role: 'user', content: await runTools(turn, tools, calls) });
    }
  } finally {
    // A tool that ignores cancellation (R04) must not hold the run: close in the background.
    void tools.close();
  }
}
