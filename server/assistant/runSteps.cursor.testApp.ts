/**
 * Shared fixture of the Cursor run-steps tests (runSteps.cursor*.test.ts): the scripted events, the per-file
 * database and app (sharedKeys.testApp.ts), and the helpers that start a scripted run and read its events and saved
 * message. Each test file keeps its own `vi.mock` of the Cursor SDK (it mounts cursorSdk.testApp.ts).
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, expect } from 'vitest';
import type { AssistantConversation, AssistantStep, User } from '../../shared/contracts.js';
import { cursorSdk, type Item } from './runSteps.cursorSdk.testApp.js';
import { assistantStore, setUpSharedKeysFixture, tearDownSharedKeysFixture } from './sharedKeys.testApp.js';

export type Ev = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => { resolve = r; });

  return { promise, resolve };
};

export function toolCall(callId: string, status: 'running' | 'completed' | 'error', extra: Record<string, unknown> = {}): Item {
  return { event: { type: 'tool_call', call_id: callId, name: 'sotai_read_page', status, args: { id: 'page-7' }, ...extra } };
}

export const thinking = (text: string): Item => ({ event: { type: 'thinking', text } });

export const stepEvents = (events: Ev[]) => events.filter((e) => e.type === 'step').map((e) => e.step as AssistantStep);

export const lastOf = (steps: AssistantStep[], id: string) => steps.filter((s) => s.id === id).at(-1)!;

interface RunOptions {
  result?: string;
  failure?: string | null;
  runMode?: 'ask' | 'agent';
}

/** Call inside a `describe`: sets up the database, the app and a member with a personal Cursor key, and returns the helpers. */
export function useCursorStepsFixture() {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let member: User;
  let slug1: string;
  const cookies: Record<'member' | 'owner', Record<string, string>> = { member: {}, owner: {} };
  const createdSpaces: string[] = [];

  beforeAll(async () => {
    let memberHeaders: Record<string, string>;
    let ownerHeaders: Record<string, string>;
    ({ teardownSchema, app, member, memberHeaders, ownerHeaders, slug1 } = await setUpSharedKeysFixture(Date.now(), createdSpaces));
    Object.assign(cookies, { member: memberHeaders, owner: ownerHeaders });
    await assistantStore.saveCursorKey(member.id, 'good-personal', 'name-of-personal', null);
  });

  afterAll(async () => {
    await tearDownSharedKeysFixture({ app, teardownSchema }, createdSpaces);
  });

  const req = (method: 'GET' | 'POST', url: string, cookie: Record<string, string>, payload?: Record<string, unknown>) =>
    app.inject({ method, url, headers: { ...cookie }, ...(payload === undefined ? {} : { payload }) });

  async function startRun(items: Item[], options: RunOptions = {}) {
    cursorSdk.state.items = items;
    cursorSdk.state.result = options.result ?? 'Done.';
    cursorSdk.state.failure = options.failure ?? null;
    const res = await req('POST', '/api/assistant/runs', cookies.member, { message: 'Where is the invite flow?', runMode: options.runMode ?? 'ask', startNew: true, space: slug1 });
    expect(res.statusCode).toBe(202);

    return res.json<{ runId: string; conversationId: string }>();
  }

  /** The NDJSON events of a run from `since`, once the run has ended. */
  async function eventsOf(runId: string, since = 0): Promise<Ev[]> {
    const res = await req('GET', `/api/assistant/runs/${runId}/events?since=${since}`, cookies.member);
    expect(res.statusCode).toBe(200);

    return res.body.split('\n').filter(Boolean).map((line) => JSON.parse(line) as Ev).filter((event) => event.type !== 'ping');
  }

  async function runToEnd(items: Item[], options: RunOptions = {}) {
    const started = await startRun(items, options);
    const events = await eventsOf(started.runId);

    return { ...started, events, steps: stepEvents(events) };
  }

  async function savedMessage(conversationId: string): Promise<AssistantConversation['messages'][number] | undefined> {
    const chat = (await req('GET', `/api/assistant/chat?conversationId=${conversationId}`, cookies.member)).json<AssistantConversation>();

    return chat.messages.filter((m) => m.role === 'assistant').at(-1);
  }

  return { req, cookies, startRun, eventsOf, runToEnd, savedMessage };
}
