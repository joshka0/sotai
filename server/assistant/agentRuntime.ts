/**
 * The `agent` adapter (docs/adr/0030-agent-runtime.md): the external agent
 * service runs the model and the tool loop, and Sotai keeps admission, context,
 * access, the run manager and history.
 *
 * One turn: open the run's tool handle, build the authorized context, sign a run
 * grant, post the system and user messages, and map the NDJSON events to the
 * progress callbacks. As in the Bedrock runtime, each turn starts from fresh
 * authorized context and the current question: earlier answers and tool results
 * are not replayed (operator decision D4, ADR 0016).
 *
 * The request uses node:http, because fetch adds a body timeout of its own that
 * would end a quiet stream before the run's idle deadline.
 */
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { AssistantFailureReason, AssistantStep } from '../../shared/contracts.js';
import { signRunGrant } from '../auth/runGrant.js';
import { AGENT_RUN_LIMITS, agentServiceAudience, agentServiceUrl } from './agentConfig.js';
import { ndjsonLines, parseAgentEvent, StepOrder, type AgentEvent, type AgentStepEvent } from './agentEvents.js';
import { assistantPromptSections, buildAssistantContext } from './context.js';
import { openGrantedRun } from './grantedRuns.js';
import { dbRecordRunUsage } from './runStore.js';
import { runtimeDeadlines, type RuntimeTurn } from './runtime.js';
import { AssistantProviderError, AssistantRunCancelledError, raceAbort } from './runtimeErrors.js';
import { stepText } from './steps.js';
import { openAssistantTools } from './tools.js';

const SERVICE_ERROR_REASON: Record<Extract<AgentEvent, { type: 'error' }>['code'], AssistantFailureReason> = {
  timeout: 'timeout',
  budget: 'limit',
  model: 'unavailable',
  tool: 'unavailable',
  internal: 'unavailable',
};

function statusFailure(status: number): AssistantProviderError {
  const reason: AssistantFailureReason = status === 401 || status === 403 ? 'credentials' : status === 429 ? 'throttled' : status >= 500 ? 'unavailable' : 'protocol';

  return new AssistantProviderError(reason, `service status ${status}`);
}

/** Sends the run. The signal closes the request and its response; the status and the body of a refusal are not passed on. */
function postRun(url: URL, grant: string, body: string, signal: AbortSignal): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;

    const request = send(url, {
      method: 'POST',
      signal,
      headers: { authorization: `Bearer ${grant}`, 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), accept: 'application/x-ndjson' },
    });

    request.on('response', resolve);
    request.on('error', () => reject(new AssistantProviderError('unavailable', 'service request failed')));
    request.end(body);
  });
}

/** A tool result as step text: the first text block of an MCP result, anything else as JSON. */
function toolOutput(result: unknown): string | undefined {
  const content = (result as { content?: unknown } | null | undefined)?.content;

  if (Array.isArray(content)) {
    const block = content.find((item: { type?: unknown; text?: unknown }) => item?.type === 'text' && typeof item.text === 'string') as { text: string } | undefined;

    if (block) return block.text;
  }

  return stepText(result);
}

function applyStep(turn: RuntimeTurn, order: StepOrder, event: AgentStepEvent): void {
  if (event.kind === 'reasoning') {
    order.acceptReasoning(event);
    turn.progress.onThinking();

    // Only Agent mode shows reasoning text (ADR 0027).
    if (turn.runMode === 'agent' && event.text) turn.progress.onStep({ kind: 'reasoning', id: event.id, text: event.text });

    return;
  }

  const { name, input } = order.acceptTool(event);
  const step: Extract<AssistantStep, { kind: 'tool' }> = { kind: 'tool', id: event.id, name, status: event.status === 'done' ? 'complete' : event.status, input: stepText(input) };

  if (event.status === 'running') turn.progress.onTool(name);
  turn.progress.onStep(event.status === 'running' ? step : { ...step, output: toolOutput(event.result) });
}

/** The answer of a run that completes. Stops reading at the terminal event, so nothing after it is applied. */
async function readEvents(turn: RuntimeTurn, response: IncomingMessage): Promise<string> {
  const order = new StepOrder();
  let answer = '';

  for await (const line of ndjsonLines(response as AsyncIterable<Buffer>)) {
    const event = parseAgentEvent(line);
    turn.onActivity();

    if (event.type === 'text') {
      answer += event.delta;

      if (event.delta) turn.progress.onTextDelta(event.delta);
    } else if (event.type === 'step') {
      applyStep(turn, order, event);
    } else if (event.type === 'error') {
      throw new AssistantProviderError(SERVICE_ERROR_REASON[event.code], `service error ${event.code}`);
    } else {
      order.assertAllFinished();

      if (!answer.trim()) throw new AssistantProviderError('protocol', 'empty final answer');
      await dbRecordRunUsage(turn.runId, turn.user.id, event).catch((error: unknown) => {
        console.warn(`assistant run ${turn.runId}: token counts not stored:`, error instanceof Error ? error.name : 'unknown error');
      });

      return answer.trim();
    }
  }

  throw new AssistantProviderError('stream', 'no terminal event');
}

export async function runAgentAssistant(turn: RuntimeTurn): Promise<string> {
  const serviceUrl = agentServiceUrl();

  if (!serviceUrl) throw new AssistantProviderError('configuration', 'AGENT_SERVICE_URL is empty');
  // The adapter starts in the same step as the run's deadlines (runtime.ts), so this is the run's total deadline.
  const { totalMs, idleMs } = runtimeDeadlines(turn.runMode);
  const deadlineAt = Date.now() + totalMs;

  let failure: AssistantProviderError | undefined;
  const failed = new AbortController();
  const signal = AbortSignal.any([turn.signal, failed.signal]);

  const tools = await raceAbort(
    () => openAssistantTools(turn.user, turn.runMode, { runId: turn.runId, conversationId: turn.conversation.id, space: turn.space, pageId: turn.pageId, publicSpace: turn.publicSpace, signal, writes: turn.writes }),
    signal,
    (late) => late.close(),
  );

  let closeGrant: (() => void) | undefined;
  let response: IncomingMessage | undefined;

  try {
    const { context } = await raceAbort(() => buildAssistantContext({ user: turn.user, runMode: turn.runMode, currentPath: turn.currentPath, space: turn.space, pageId: turn.pageId, publicSpace: turn.publicSpace }), signal);
    const sections = assistantPromptSections(context, turn.runMode);

    const body = JSON.stringify({
      messages: [
        { role: 'system', content: sections.filter((s) => s.role === 'instruction').map((s) => s.text).join('\n\n') },
        { role: 'user', content: [...sections.filter((s) => s.role === 'navigation').map((s) => s.text), turn.message].join('\n\n') },
      ],
      mode: turn.runMode,
      deadlineMs: Math.max(1, deadlineAt - Date.now()),
      idleTimeoutMs: idleMs,
      maxModelRequests: AGENT_RUN_LIMITS.modelRequests,
      maxOutputTokensPerRequest: AGENT_RUN_LIMITS.outputTokensPerRequest,
      maxTotalTokens: AGENT_RUN_LIMITS.totalTokens,
    });

    if (Buffer.byteLength(body) > AGENT_RUN_LIMITS.requestBytes) throw new AssistantProviderError('limit', 'request size');

    const publicSpace = turn.publicSpace?.trim() || null;
    const scp = turn.runMode === 'agent' ? 'read write' : 'read';
    const grant = await signRunGrant({ sub: turn.user.id, run: turn.runId, scp, space: publicSpace, exp: Math.ceil(deadlineAt / 1000) }, agentServiceAudience(serviceUrl));
    closeGrant = openGrantedRun({
      runId: turn.runId,
      userId: turn.user.id,
      publicSpace,
      scp,
      tools,
      signal,
      onActivity: turn.onActivity,
      fail: (reason, detail) => {
        failure ??= new AssistantProviderError(reason, detail);
        failed.abort();
      },
    });
    response = await raceAbort(() => postRun(new URL('/api/sotai/runs', `${serviceUrl}/`), grant, body, signal), signal);

    if (response.statusCode !== 200) throw statusFailure(response.statusCode ?? 0);

    return await readEvents(turn, response);
  } catch (error) {
    if (failure) throw failure;

    if (signal.aborted) throw new AssistantRunCancelledError();

    if (error instanceof AssistantProviderError) throw error;
    throw new AssistantProviderError('stream', 'service stream failed');
  } finally {
    closeGrant?.();
    response?.destroy();
    // A tool that ignores cancellation must not hold the run: close in the background.
    void tools.close();
  }
}
