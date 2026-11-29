// @vitest-environment jsdom
/**
 * The signed-in panel shows a run's steps (ADR 0027): tool rows and reasoning, live from the run's `step` events,
 * from the snapshot after F5, and from the saved answer after a reload or from History. The real run provider and the
 * real panel run; only fetch is replaced, with a server that streams the NDJSON events the test feeds by hand.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AssistantConversation, AssistantRunInfo, AssistantStep, CursorAssistantSettings } from '@shared/contracts';
import { ToastProvider } from '../ui/Toast';
import { AssistantRunProvider } from './runState';
import { FixedSession } from '../fk/session/acceptance.steps';
import { AssistantPanel } from './AssistantPanel';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

const SETTINGS: CursorAssistantSettings = {
  runtime: 'cursor',
  model: 'auto',
  apiKeyConfigured: true,
  apiKeySource: 'personal',
  apiKeyName: 'k',
  personalKeysAllowed: true,
  encryptionAvailable: true,
  runtimeAvailable: true,
};

const CURRENT = '9a1c1f0e-2b6e-4f7b-9d2a-1c1c1c1c1c01';

const EARLIER = '9a1c1f0e-2b6e-4f7b-9d2a-1c1c1c1c1c09';

const encoder = new TextEncoder();

const READ_PAGE: AssistantStep = { kind: 'tool', id: 'toolu-1', name: 'sotai_read_page', status: 'complete', input: '{"id":"page-7"}', output: 'Quarterly plan: ship the invite flow.' };

const SEARCH: AssistantStep = { kind: 'tool', id: 'toolu-2', name: 'sotai_search_pages', status: 'complete', input: '{"query":"invite"}', output: '3 pages' };

const THOUGHT: AssistantStep = { kind: 'reasoning', id: 'reasoning-1', text: 'The invite flow lives in Settings, so I will read that page first.' };

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

/** One NDJSON response the test writes to by hand. */
function liveStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });

  return {
    response: () => new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } }),
    send: (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
    close: () => controller.close(),
  };
}

interface Server {
  chat: AssistantConversation;
  earlier: AssistantConversation;
  activeRun: AssistantRunInfo | null;
  streams: Map<string, ReturnType<typeof liveStream>>;
  fetchMock: ReturnType<typeof vi.fn>;
}

let server: Server;

function stream(url: string) {
  if (!server.streams.has(url)) server.streams.set(url, liveStream());

  return server.streams.get(url)!;
}

function stubServer(init: { chat: AssistantConversation; earlier?: AssistantConversation; activeRun?: AssistantRunInfo | null }) {
  server = {
    chat: init.chat,
    earlier: init.earlier ?? { conversationId: EARLIER, title: 'Export', model: 'auto', messages: [] },
    activeRun: init.activeRun ?? null,
    streams: new Map(),
    fetchMock: vi.fn(),
  };
  server.fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);

    if (url === '/api/assistant/settings') return jsonResponse(SETTINGS);

    if (url === `/api/assistant/chat?conversationId=${EARLIER}`) return jsonResponse(server.earlier);

    if (url.startsWith('/api/assistant/chat')) return jsonResponse({ ...server.chat, activeRun: server.activeRun });

    if (url === '/api/assistant/runs/active') return jsonResponse({ run: server.activeRun });

    if (url === '/api/assistant/conversations') {
      return jsonResponse({
        items: [
          { conversationId: CURRENT, title: 'Invites', model: 'auto', createdAt: '2026-10-01T10:00:00.000Z', updatedAt: '2026-10-01T10:00:05.000Z' },
          { conversationId: EARLIER, title: null, model: 'auto', createdAt: '2026-09-20T10:00:00.000Z', updatedAt: '2026-09-20T10:00:05.000Z' },
        ],
      });
    }

    if (url === '/api/spaces') return jsonResponse({ spaces: [] });

    if (url === '/api/assistant/runs' && init?.method === 'POST') return jsonResponse({ runId: 'run-1', conversationId: CURRENT }, 202);

    if (url.startsWith('/api/assistant/runs/') && url.includes('/events?since=')) return stream(url).response();

    return jsonResponse({ error: 'not found' }, 404);
  });
  vi.stubGlobal('fetch', server.fetchMock);
}

const QUESTION = { id: 'q1', role: 'user' as const, content: 'How do I invite someone?', createdAt: '2026-10-01T10:00:00.000Z' };

const emptyChat = (): AssistantConversation => ({ conversationId: CURRENT, title: 'Invites', model: 'auto', messages: [QUESTION] });

const savedChat = (steps?: AssistantStep[]): AssistantConversation => ({
  ...emptyChat(),
  messages: [QUESTION, { id: 'a1', role: 'assistant', content: 'Use the Invite button in Settings.', createdAt: '2026-10-01T10:00:05.000Z', feedback: null, ...(steps ? { steps } : {}) }],
});

let client: QueryClient;

function renderPanel() {
  return render(
    <QueryClientProvider client={client}>
      <FixedSession><ToastProvider>
        <MemoryRouter>
          <AssistantRunProvider>
            <AssistantPanel open onClose={() => {}} />
          </AssistantRunProvider>
        </MemoryRouter>
      </ToastProvider></FixedSession>
    </QueryClientProvider>,
  );
}

const toolRows = () => [...document.querySelectorAll<HTMLElement>('[data-slot="chat-tool"]')];

const rowOf = (name: string) => toolRows().find((row) => row.textContent?.includes(name));

const rowTrigger = (row: HTMLElement) => row.querySelector('button') as HTMLButtonElement;

const reasoningTriggers = () => screen.queryAllByRole('button', { name: /^Reasoning/ });

const shown = (element: Element | null) => element !== null && element.closest('[hidden]') === null;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function ask(question: string) {
  const field = (await screen.findByRole('textbox', { name: /^Ask about / })) as HTMLTextAreaElement;
  await userEvent.type(field, `${question}{Enter}`);
  await waitFor(() => expect(server.fetchMock.mock.calls.some(([url]) => String(url) === '/api/assistant/runs/run-1/events?since=0')).toBe(true));

  return stream('/api/assistant/runs/run-1/events?since=0');
}

describe('a run in progress', () => {
  it('AS23 AS28 shows each tool step as a row with its tool name, running then complete in place with no duplicate row, and an error step as an error row', async () => {
    stubServer({ chat: emptyChat() });
    renderPanel();
    const events = await ask('Where is the invite flow?');

    events.send({ seq: 1, type: 'step', step: { kind: 'tool', id: 'toolu-1', name: 'sotai_read_page', status: 'running', input: '{"id":"page-7"}' } });
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    expect(toolRows()[0]!.getAttribute('data-state')).toBe('input-available');
    // A running row shimmers: its name is drawn twice.
    expect(within(toolRows()[0]!).getAllByText('sotai_read_page').length).toBeGreaterThan(1);

    events.send({ seq: 2, type: 'step', step: READ_PAGE });
    await waitFor(() => expect(toolRows()[0]!.getAttribute('data-state')).toBe('output-available'));
    expect(toolRows()).toHaveLength(1);
    expect(within(toolRows()[0]!).getAllByText('sotai_read_page')).toHaveLength(1);

    events.send({ seq: 3, type: 'step', step: { kind: 'tool', id: 'toolu-2', name: 'sotai_update_page', status: 'running', input: '{"id":"page-7"}' } });
    events.send({ seq: 4, type: 'step', step: { kind: 'tool', id: 'toolu-2', name: 'sotai_update_page', status: 'error', input: '{"id":"page-7"}', output: 'Permission denied.' } });
    await waitFor(() => expect(toolRows()).toHaveLength(2));
    await waitFor(() => expect(rowOf('sotai_update_page')!.getAttribute('data-state')).toBe('output-error'));
    expect(toolRows().map((row) => row.getAttribute('data-state'))).toEqual(['output-available', 'output-error']);
    expect(rowOf('sotai_read_page')).toBe(toolRows()[0]);
  });

  it('AS24 AS25 opening a row shows the input and the result; an error row shows its text as the error', async () => {
    stubServer({ chat: emptyChat() });
    renderPanel();
    const events = await ask('Where is the invite flow?');
    events.send({ seq: 1, type: 'step', step: READ_PAGE });
    events.send({ seq: 2, type: 'step', step: { kind: 'tool', id: 'toolu-2', name: 'sotai_update_page', status: 'error', input: '{"id":"page-7"}', output: 'Permission denied.' } });
    await waitFor(() => expect(toolRows()).toHaveLength(2));

    await userEvent.click(rowTrigger(rowOf('sotai_read_page')!));
    const read = rowOf('sotai_read_page')!;
    expect(read.querySelector('[data-slot="chat-tool-args"]')!.textContent).toContain('page-7');
    expect(read.querySelector('[data-slot="chat-tool-result"]')!.textContent).toContain('Quarterly plan: ship the invite flow.');

    await userEvent.click(rowTrigger(rowOf('sotai_update_page')!));
    const failed = rowOf('sotai_update_page')!;
    expect(failed.querySelector('[data-slot="chat-tool-error"]')!.textContent).toContain('Permission denied.');
    expect(failed.querySelector('[data-slot="chat-tool-result"]')).toBeNull();
  });

  it('AS26 says a step was cut when the server marks it truncated', async () => {
    stubServer({ chat: emptyChat() });
    renderPanel();
    const events = await ask('Read the long page');
    events.send({ seq: 1, type: 'step', step: { ...READ_PAGE, truncated: true } });
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    await userEvent.click(rowTrigger(toolRows()[0]!));
    expect(screen.getByText(/Cut to fit/)).toBeTruthy();
  });

  it('AS27 AS28 shows reasoning in a disclosure that stays closed while it streams, as one block that grows in place', async () => {
    stubServer({ chat: emptyChat() });
    renderPanel();
    const events = await ask('Where is the invite flow?');

    events.send({ seq: 1, type: 'step', step: { kind: 'reasoning', id: 'reasoning-1', text: 'The invite flow' } });
    await waitFor(() => expect(reasoningTriggers()).toHaveLength(1));
    expect(reasoningTriggers()[0]!.getAttribute('aria-expanded')).toBe('false');

    events.send({ seq: 2, type: 'step', step: THOUGHT });
    await waitFor(() => expect(screen.queryAllByText(THOUGHT.text)).toHaveLength(1));
    expect(reasoningTriggers()).toHaveLength(1);
    expect(reasoningTriggers()[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(shown(screen.getByText(THOUGHT.text))).toBe(false);

    await userEvent.click(reasoningTriggers()[0]!);
    expect(shown(screen.getByText(THOUGHT.text))).toBe(true);
  });

  it('AS29 after F5 shows the steps of the snapshot, then the live updates, with no duplicate rows', async () => {
    const snapshot: AssistantRunInfo = {
      runId: 'run-1',
      conversationId: CURRENT,
      runMode: 'agent',
      status: 'running',
      step: { status: 'tool', label: 'sotai_search_pages' },
      steps: [THOUGHT, READ_PAGE, { ...SEARCH, status: 'running', output: undefined }],
      text: 'Partial answer',
      seq: 5,
      error: null,
      messageId: null,
      startedAt: '2026-10-01T10:00:01.000Z',
      finishedAt: null,
    };

    stubServer({ chat: emptyChat(), activeRun: snapshot });
    renderPanel();

    await waitFor(() => expect(toolRows()).toHaveLength(2));
    expect(reasoningTriggers()).toHaveLength(1);
    expect(toolRows().map((row) => row.getAttribute('data-state'))).toEqual(['output-available', 'input-available']);

    const events = stream('/api/assistant/runs/run-1/events?since=5');
    // Events after the snapshot: the running search finishes, then a new tool starts. A replay may repeat a known id.
    events.send({ seq: 6, type: 'step', step: SEARCH });
    events.send({ seq: 7, type: 'step', step: { kind: 'tool', id: 'toolu-3', name: 'sotai_list_tree', status: 'running', input: '{"space":"docs"}' } });
    await waitFor(() => expect(toolRows()).toHaveLength(3));
    expect(toolRows().map((row) => row.getAttribute('data-state'))).toEqual(['output-available', 'output-available', 'input-available']);
    expect(toolRows().map((row) => (row.textContent ?? '').includes('sotai_read_page'))).toEqual([true, false, false]);
    expect(reasoningTriggers()).toHaveLength(1);
  });

  it('AS33 when the run completes, the live steps are replaced by the saved ones, never shown twice', async () => {
    stubServer({ chat: emptyChat() });
    renderPanel();
    const events = await ask('Where is the invite flow?');
    events.send({ seq: 1, type: 'step', step: THOUGHT });
    events.send({ seq: 2, type: 'step', step: READ_PAGE });
    events.send({ seq: 3, type: 'step', step: SEARCH });
    await waitFor(() => expect(toolRows()).toHaveLength(2));

    const saved: AssistantStep[] = [THOUGHT, READ_PAGE, SEARCH];
    server.chat = savedChat(saved);
    let mostRows = 0;
    let mostReasoning = 0;

    const observer = new MutationObserver(() => {
      mostRows = Math.max(mostRows, toolRows().length);
      mostReasoning = Math.max(mostReasoning, reasoningTriggers().length);
    });

    observer.observe(document.body, { childList: true, subtree: true });

    try {
      events.send({ seq: 4, type: 'complete', conversationId: CURRENT, message: { id: 'a1', role: 'assistant', content: 'Use the Invite button in Settings.', createdAt: '2026-10-01T10:00:05.000Z', steps: saved } });
      events.close();
      await screen.findByText('Use the Invite button in Settings.');
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull());
      await new Promise((resolve) => setTimeout(resolve, 300));
    } finally {
      observer.disconnect();
    }

    expect(screen.getAllByText('Use the Invite button in Settings.')).toHaveLength(1);
    expect(toolRows()).toHaveLength(2);
    expect(reasoningTriggers()).toHaveLength(1);
    expect(mostRows).toBeLessThanOrEqual(2);
    expect(mostReasoning).toBeLessThanOrEqual(1);
  });
});

describe('saved answers', () => {
  const before = (first: Node, second: Node) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('AS31 shows the tool rows and the reasoning of a saved answer above the answer, after a reload', async () => {
    stubServer({ chat: savedChat([THOUGHT, READ_PAGE, SEARCH]) });
    renderPanel();
    const answer = await screen.findByText('Use the Invite button in Settings.');
    await waitFor(() => expect(toolRows()).toHaveLength(2));
    expect(reasoningTriggers()).toHaveLength(1);
    expect(toolRows().map((row) => (row.textContent ?? '').includes('sotai_read_page'))).toEqual([true, false]);

    for (const part of [...toolRows(), reasoningTriggers()[0]!]) expect(before(part, answer)).toBe(true);

    await userEvent.click(rowTrigger(rowOf('sotai_read_page')!));
    expect(rowOf('sotai_read_page')!.querySelector('[data-slot="chat-tool-result"]')!.textContent).toContain('Quarterly plan');
  });

  it('AS31 shows the steps of an answer in a conversation opened from History', async () => {
    stubServer({
      chat: savedChat(),
      earlier: {
        conversationId: EARLIER,
        title: 'Export',
        model: 'auto',
        messages: [
          { id: 'q9', role: 'user', content: 'How do I export a space?', createdAt: '2026-09-20T10:00:00.000Z' },
          { id: 'a9', role: 'assistant', content: 'Use the export menu.', createdAt: '2026-09-20T10:00:05.000Z', feedback: null, steps: [{ kind: 'tool', id: 'toolu-9', name: 'sotai_list_spaces', status: 'complete', input: '{}', output: '[]' }] },
        ],
      },
    });
    renderPanel();
    await screen.findByText('Use the Invite button in Settings.');
    expect(toolRows()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    const dialog = await screen.findByRole('dialog', { name: 'History' });
    await userEvent.click(await within(dialog).findByRole('row', { name: /Untitled conversation/ }));

    await screen.findByText('Use the export menu.');
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    expect(toolRows()[0]!.textContent).toContain('sotai_list_spaces');
  });

  it('AS32 shows only the answer for a saved message without steps, whether the field is absent or empty', async () => {
    stubServer({ chat: savedChat() });
    const view = renderPanel();
    await screen.findByText('Use the Invite button in Settings.');
    expect(toolRows()).toHaveLength(0);
    expect(reasoningTriggers()).toHaveLength(0);
    view.unmount();

    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    stubServer({ chat: savedChat([]) });
    renderPanel();
    await screen.findByText('Use the Invite button in Settings.');
    expect(toolRows()).toHaveLength(0);
    expect(reasoningTriggers()).toHaveLength(0);
  });
});
