/**
 * A scripted Cursor SDK for the run-steps tests (runSteps.cursor*.test.ts): its run streams the `tool_call` and
 * `thinking` events and the text deltas that `state.items` lists, in order. Each test file mounts it with
 * `vi.mock('@cursor/sdk', ...)`, which cannot live here.
 */
import { vi } from 'vitest';

export type Item = { text: string } | { event: Record<string, unknown> } | { wait: Promise<void> } | { untilCancelled: true };

export function createCursorSdk() {
  const state = {
    items: [] as Array<Item>,
    result: 'Done.',
    failure: null as string | null,
    cancelled: false,
    release: null as null | (() => void),
  };

  const agent = {
    reload: async () => {},
    close: async () => {},
    send: vi.fn(async (_prompt: string, options: { onDelta?: (delta: { update: Record<string, unknown> }) => void }) => {
      let closed: () => void = () => {};

      const closedPromise = new Promise<void>((resolve) => { closed = resolve; });
      state.cancelled = false;

      return {
        supports: () => true,
        async *stream() {
          for (const item of state.items) {
            if ('text' in item) options.onDelta?.({ update: { type: 'text-delta', text: item.text } });
            else if ('event' in item) yield item.event;
            else if ('wait' in item) await item.wait;
            else await closedPromise;
          }
        },
        wait: async () => {
          if (state.cancelled) return { status: 'cancelled' };

          if (state.failure) return { status: 'error', error: { message: state.failure } };

          return { status: 'finished', result: state.result };
        },
        cancel: async () => {
          state.cancelled = true;
          closed();
        },
      };
    }),
  };

  return {
    state,
    agent,
    me: vi.fn(async () => ({ apiKeyName: 'name', userEmail: null })),
    resume: vi.fn(async () => agent),
    create: vi.fn(async () => agent),
    configure: vi.fn(),
  };
}

export const cursorSdk = createCursorSdk();

export const cursorSdkModule = {
  Cursor: { configure: cursorSdk.configure, me: cursorSdk.me, models: { list: vi.fn(async () => []) } },
  JsonlLocalAgentStore: class {},
  Agent: { resume: cursorSdk.resume, create: cursorSdk.create },
};
