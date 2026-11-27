import { productName } from '../theme/index.js';
/**
 * AI assistant, Cursor adapter — runs one turn through the Cursor Agent SDK
 * behind the provider-neutral boundary (runtime.ts). Ported from a sibling
 * project's server/assistant/cursor-runtime.ts, adapted to Sotai: no Express
 * `Request` (the in-process MCP tools are built from `{ user, runMode }`), and
 * no uploads/elementContext/personalization/systemAccess (see workspace.ts).
 *
 * The boundary owns the deadlines; this adapter maps its abort signal to
 * `run.cancel()` and the SDK's deltas and stream events to the normalized
 * progress callbacks. Every setup step and the send start through
 * `raceAbort`, so nothing starts after the signal aborts. An aborted run
 * settles only after `run.cancel()` has returned (at most RELEASE_CAP_MS):
 * Stop, Off and user removal close the provider request in flight.
 */
import { mkdir } from 'node:fs/promises';
import type { ModelSelection, SDKAgent, SDKMessage } from '@cursor/sdk';
import { buildAssistantTools } from './cursorTools.js';
import { assistantPromptSections } from './context.js';
import { prepareAssistantWorkspace, resolveAssistantStateDir } from './workspace.js';
import { ensureAssistantCursorPermissions } from './cursorCliConfig.js';
import { filterAssistantModels } from './models.js';
import { AssistantRunCancelledError, RELEASE_CAP_MS, raceAbort, withCap } from './runtimeErrors.js';
import type { RuntimeProgress, RuntimeTurn } from './runtime.js';
import { assertCursorRuntime } from './runtimePolicy.js';
import { stepText } from './steps.js';

export type RunAssistantInput = Omit<RuntimeTurn, 'signal' | 'progress' | 'onActivity' | 'publicSpace'> & {
  apiKey: string;
  publicSpace?: string | null;
  signal?: AbortSignal;
  progress?: Partial<RuntimeProgress>;
  onActivity?: () => void;
};

/**
 * The only built-in tool family the model is offered: `mcp`, which carries the
 * in-process custom tools of tools.ts (the RBAC-checked Sotai tools,
 * report_unanswered_question, read_skill). Everything else the Cursor agent
 * ships — shell, read, grep, glob, ls, edit, web fetch/search, subagents — is
 * OFF. The agent runs without an OS sandbox (see sandboxOptions below), so
 * those tools are not confined to the conversation workspace: with them the
 * model could read the git repositories of every space (and other users'
 * assistant state) straight from the server's disk, around the per-user access
 * checks of the Sotai tools. A deny-list of shell names (cursorCliConfig.ts)
 * and a sentence in the system prompt are not a boundary; an allow-list of one
 * tool family is. Not persisted by the SDK: it must be passed on every
 * Agent.create AND Agent.resume (agentOptions below is used for both).
 */
export const ASSISTANT_BUILTIN_TOOLS: string[] = ['mcp'];

function modelSelection(model: string): ModelSelection {
  if (/^composer/i.test(model)) return { id: model, params: [{ id: 'fast', value: 'false' }] };

  return { id: model };
}

/** @cursor/sdk requires Node >= 22.13 (its own package.json engines field) — checked up front so a stale local dev process gets a clear 503 instead of an opaque dynamic-import failure. */
export function cursorRuntimeAvailable(): boolean {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);

  return major > 22 || (major === 22 && minor >= 13);
}

let configuredStateDir: string | null = null;

async function loadCursorSdk() {
  if (!cursorRuntimeAvailable()) throw new Error('Cursor SDK requires Node.js 22.13 or newer');

  return import('@cursor/sdk');
}

async function configureSdk(): Promise<Awaited<ReturnType<typeof loadCursorSdk>>> {
  const sdk = await loadCursorSdk();
  const stateDir = resolveAssistantStateDir();

  if (configuredStateDir !== stateDir) {
    await mkdir(stateDir, { recursive: true });
    sdk.Cursor.configure({
      local: { useHttp1ForAgent: true, store: new sdk.JsonlLocalAgentStore(stateDir) },
    });
    configuredStateDir = stateDir;
  }

  return sdk;
}

/**
 * The calls outside a run (key check, model catalog) have no run signal: each
 * checks the policy after the SDK has loaded, in the same synchronous step as
 * the call, and refuses (409) once Off or another runtime is published.
 */
export async function verifyCursorApiKey(apiKey: string): Promise<{ apiKeyName: string; email: string | null }> {
  const { Cursor } = await loadCursorSdk();
  assertCursorRuntime();
  const user = await Cursor.me({ apiKey });

  return { apiKeyName: user.apiKeyName, email: user.userEmail ?? null };
}

export async function listCursorModels(apiKey: string): Promise<Array<{ id: string; label: string; description: string | null }>> {
  const { Cursor } = await loadCursorSdk();
  assertCursorRuntime();
  const models = await Cursor.models.list({ apiKey });

  return filterAssistantModels(
    models.map((model) => ({ id: model.id, label: model.displayName || model.id, description: model.description ?? null })),
  );
}

async function resumeOrCreateAgent(
  sdk: Awaited<ReturnType<typeof loadCursorSdk>>,
  agentId: string,
  options: Parameters<typeof sdk.Agent.create>[0],
): Promise<SDKAgent> {
  try {
    return await sdk.Agent.resume(agentId, options);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (!/not found/i.test(message)) throw error;
  }

  try {
    return await sdk.Agent.create({ ...options, agentId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    if (!/unique constraint|SQLITE_CONSTRAINT|agents\.agent_id/i.test(message)) throw error;

    return sdk.Agent.resume(agentId, options);
  }
}

export async function runCursorAssistant(input: RunAssistantInput): Promise<string> {
  const signal = input.signal ?? new AbortController().signal;
  const activity = () => input.onActivity?.();
  const agentId = input.conversation.cursorAgentId;

  if (!agentId) throw new Error('a Cursor run needs a Cursor conversation');

  const workspace = await raceAbort(() => prepareAssistantWorkspace({
    user: input.user,
    conversationId: input.conversation.id,
    runMode: input.runMode,
    currentPath: input.currentPath,
    space: input.space,
    pageId: input.pageId,
    publicSpace: input.publicSpace ?? null,
  }), signal);

  const toolsHandle = await raceAbort(() => buildAssistantTools(input.user, input.runMode, {
    runId: input.runId,
    conversationId: input.conversation.id,
    space: input.space,
    pageId: input.pageId,
    publicSpace: input.publicSpace ?? null,
    signal,
    writes: input.writes,
  }), signal, (late) => late.close());

  const agentOptions = {
    apiKey: input.apiKey,
    model: modelSelection(input.conversation.model),
    name: input.conversation.title ?? `${productName()} AI`,
    mode: 'agent' as const,
    tools: ASSISTANT_BUILTIN_TOOLS,
    local: {
      cwd: workspace.root,
      settingSources: [],
      customTools: toolsHandle.tools,
      // Same reasoning as the Hub original: the Cursor SDK's own sandbox
      // classifier can't currently be combined with in-process
      // custom-user-tools. Isolation is the per-conversation cwd plus the
      // RBAC-checked MCP tools themselves, not an OS sandbox.
      sandboxOptions: { enabled: false },
      autoReview: false,
    },
  };

  try {
    ensureAssistantCursorPermissions();
    const sdk = await raceAbort(() => configureSdk(), signal);
    const agent = await raceAbort(() => resumeOrCreateAgent(sdk, agentId, agentOptions), signal, async (late) => late.close());

    try {
      await raceAbort(() => agent.reload().catch(() => undefined), signal);

      // The context is inlined into the prompt: every extra file read is a
      // separate model turn (the first run spent 8-10 read/glob calls before
      // its first action). Skills stay files: they are large and each is
      // needed for its own topic only.
      const prompt = [
        ...assistantPromptSections(workspace, input.runMode).map((section) => section.text),
        '---',
        `User: ${input.message}`,
      ].join('\n\n');

      const steps = cursorSteps(input.progress);

      const run = await raceAbort(
        () => agent.send(prompt, {
          local: { customTools: toolsHandle.tools },
          onDelta: ({ update }) => {
            activity();

            if (update.type === 'text-delta') {
              steps.onText();
              input.progress?.onTextDelta?.(update.text);
            }

            if (update.type === 'tool-call-started') input.progress?.onTool?.(update.toolCall.type);
          },
        }),
        signal,
        (late) => late.cancel(),
      );

      let cancelled: Promise<void> | undefined;
      const abort = () => { cancelled ??= run.cancel(); };

      signal.addEventListener('abort', abort, { once: true });

      if (signal.aborted) abort();

      try {
        const result = await raceAbort(
          async () => {
            if (run.supports('stream')) {
              for await (const event of run.stream()) {
                activity();
                steps.onEvent(event);

                if (event.type === 'thinking') input.progress?.onThinking?.();
                else if (event.type === 'tool_call') input.progress?.onTool?.(event.name);
                else if (event.type === 'task' && event.text) input.progress?.onThinking?.(event.text);
              }
            }

            return run.wait();
          },
          signal,
        );

        if (result.status === 'cancelled') throw new AssistantRunCancelledError();

        if (result.status !== 'finished') throw new Error(result.error?.message ?? `Cursor agent run ${result.status}`);
        const reply = result.result?.trim();

        if (!reply) throw new Error('Cursor agent returned an empty response');

        return reply;
      } finally {
        signal.removeEventListener('abort', abort);

        if (cancelled) await withCap(cancelled, RELEASE_CAP_MS);
      }
    } finally {
      // close() after a cancelled or hung run may wait for it — do not hold
      // the HTTP response hostage: give it ~5 s and let go.
      await withCap(Promise.resolve().then(() => agent.close()), 5_000);
    }
  } finally {
    await withCap(toolsHandle.close(), 5_000);
  }
}

/**
 * Maps the SDK's stream events to run steps (ADR 0027): a tool call by its call id, and consecutive thinking events
 * as one reasoning step that a tool call or answer text ends.
 */
function cursorSteps(progress: Partial<RuntimeProgress> | undefined): { onText: () => void; onEvent: (event: SDKMessage) => void } {
  let reasoning: { id: string; text: string } | null = null;
  let passages = 0;

  return {
    onText: () => {
      reasoning = null;
    },
    onEvent: (event) => {
      if (event.type === 'thinking' && event.text) {
        reasoning ??= { id: `reasoning-${passages++}`, text: '' };
        reasoning.text += event.text;
        progress?.onStep?.({ kind: 'reasoning', id: reasoning.id, text: reasoning.text });
      } else if (event.type === 'tool_call') {
        reasoning = null;
        const input = stepText(event.args);
        const output = stepText(event.result);
        progress?.onStep?.({
          kind: 'tool',
          id: event.call_id,
          name: event.name,
          status: event.status === 'completed' ? 'complete' : event.status,
          ...(input === undefined ? {} : { input }),
          ...(output === undefined ? {} : { output }),
          ...(event.truncated?.args || event.truncated?.result ? { truncated: true } : {}),
        });
      }
    },
  };
}
