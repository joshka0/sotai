// @vitest-environment jsdom
/**
 * The chat panel's conversation on the chat kit parts: what Enter and Stop send, the run in progress (step line,
 * tool trail, no actions while it goes), the actions under saved answers (copy, rating by keyboard), and picking an
 * earlier conversation from History. The run hook is a hand-driven stub; the HTTP layer is a fetch stub.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AssistantConversation, AssistantRunStep, AssistantStep, CursorAssistantSettings } from '@shared/contracts';
import { ToastProvider } from '../ui/Toast';
import { FixedSession } from '../fk/session/acceptance.steps';
import { AssistantPanel } from './AssistantPanel';

const run = vi.hoisted(() => ({
  activeRun: null as null,
  streamText: '',
  step: null as AssistantRunStep | null,
  steps: [] as AssistantStep[],
  isRunning: false,
  reconnecting: false,
  lastMessage: null as null,
  start: vi.fn(),
  stop: vi.fn(),
  setPanelOpen: () => {},
}));

vi.mock('./runState', () => ({ useAssistantRun: () => run }));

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

const ANSWER_ID = '9a1c1f0e-2b6e-4f7b-9d2a-1c1c1c1c1c02';

const CURRENT_CHAT: AssistantConversation = {
  conversationId: CURRENT,
  title: 'Invites',
  model: 'auto',
  messages: [
    { id: 'q1', role: 'user', content: 'How do I invite someone?', createdAt: '2026-10-01T10:00:00.000Z' },
    { id: ANSWER_ID, role: 'assistant', content: 'Use **Invite**.', createdAt: '2026-10-01T10:00:05.000Z', feedback: null },
  ],
};

const EARLIER_CHAT: AssistantConversation = {
  conversationId: EARLIER,
  title: 'Export',
  model: 'auto',
  messages: [{ id: 'q9', role: 'user', content: 'How do I export a space?', createdAt: '2026-09-20T10:00:00.000Z' }],
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response;
}

let fetchMock: ReturnType<typeof vi.fn>;

const feedbackPuts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init.body)) }));

function stubApi(chat: AssistantConversation = CURRENT_CHAT) {
  // Like the server, remember the stored rating so the refetch after a PUT agrees with it.
  let rating: 'up' | 'down' | null = null;
  fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);

    if (url === '/api/assistant/settings') return jsonResponse(SETTINGS);

    if (url === `/api/assistant/chat?conversationId=${EARLIER}`) return jsonResponse(EARLIER_CHAT);

    if (url.startsWith('/api/assistant/chat')) return jsonResponse({ ...chat, messages: chat.messages.map((m) => (m.id === ANSWER_ID ? { ...m, feedback: rating } : m)) });

    if (url === '/api/assistant/conversations') {
      return jsonResponse({
        items: [
          { conversationId: CURRENT, title: 'Invites', model: 'auto', createdAt: '2026-10-01T10:00:00.000Z', updatedAt: '2026-10-01T10:00:05.000Z' },
          { conversationId: EARLIER, title: null, model: 'auto', createdAt: '2026-09-20T10:00:00.000Z', updatedAt: '2026-09-20T10:00:05.000Z' },
        ],
      });
    }

    if (url === '/api/spaces') return jsonResponse({ spaces: [] });

    if (init?.method === 'PUT' && url.endsWith('/feedback')) {
      rating = JSON.parse(String(init.body)).rating;

      return jsonResponse({ messageId: ANSWER_ID, rating });
    }

    return jsonResponse({ error: 'not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
}

let client: QueryClient;

function tree() {
  return (
    <QueryClientProvider client={client}>
      <FixedSession><ToastProvider>
        <MemoryRouter>
          <AssistantPanel open onClose={onClose} />
        </MemoryRouter>
      </ToastProvider></FixedSession>
    </QueryClientProvider>
  );
}

const onClose = vi.fn();

/** Re-render with `view.rerender(tree())` after changing `run`: the panel updates in place, cache and draft stay. */
function renderPanel() {
  return render(tree());
}

const composer = async () => (await screen.findByRole('textbox', { name: /^Ask about / })) as HTMLTextAreaElement;

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  Object.assign(run, { streamText: '', step: null, steps: [], isRunning: false, reconnecting: false });
  run.start.mockReset().mockResolvedValue({ runId: 'r1', conversationId: CURRENT });
  run.stop.mockReset().mockResolvedValue(undefined);
  onClose.mockReset();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  stubApi();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('sending', () => {
  it('sends the trimmed draft once on Enter, in Agent mode, to the conversation on screen, and clears the field', async () => {
    // The run is accepted only after the check: until then the question stands on screen as the user wrote it.
    let accept!: () => void;
    run.start.mockImplementation(() => new Promise((resolve) => (accept = () => resolve({ runId: 'r1', conversationId: CURRENT }))));
    renderPanel();
    const field = await composer();
    await screen.findByText('How do I invite someone?');
    await userEvent.type(field, '  Can I invite a guest?  {Enter}');

    await waitFor(() => expect(run.start).toHaveBeenCalledTimes(1));
    expect(run.start.mock.calls[0]![0]).toMatchObject({ message: 'Can I invite a guest?', runMode: 'agent', conversationId: CURRENT, startNew: false });
    expect(field.value).toBe('');
    expect(screen.getByText('Can I invite a guest?')).toBeTruthy();
    accept();
  });

  it('sends in Ask mode after the switch is pressed, and a new line with Shift+Enter sends nothing', async () => {
    renderPanel();
    const field = await composer();
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await userEvent.type(field, 'First line{Shift>}{Enter}{/Shift}Second line');
    expect(run.start).not.toHaveBeenCalled();
    expect(field.value).toBe('First line\nSecond line');

    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(run.start).toHaveBeenCalledTimes(1));
    expect(run.start.mock.calls[0]![0]).toMatchObject({ message: 'First line\nSecond line', runMode: 'ask' });
  });

  it('sends nothing for an empty or whitespace-only draft', async () => {
    renderPanel();
    const field = await composer();
    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.type(field, '   {Enter}');
    expect(run.start).not.toHaveBeenCalled();
  });

  it('takes the optimistic question back and tells the user when the run could not start', async () => {
    run.start.mockRejectedValue(new Error('offline'));
    renderPanel();
    const field = await composer();
    await userEvent.type(field, 'Will this fail?{Enter}');
    await screen.findByText(/Couldn't send the message|offline/);
    await waitFor(() => expect(screen.queryByText('Will this fail?')).toBeNull());
  });

  it('locks the mode switch and the field while a run goes, and Enter sends nothing', async () => {
    run.isRunning = true;
    renderPanel();
    await composer();
    expect((screen.getByRole('button', { name: 'Ask' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Agent' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(await composer(), { key: 'Enter' });
    expect(run.start).not.toHaveBeenCalled();
  });
});

describe('stopping', () => {
  it('stops the run with the Stop button, sends no message, and keeps the partial text as an answer that can be copied but not rated', async () => {
    run.isRunning = true;
    run.streamText = 'Open the member list and';
    run.step = { status: 'writing' };
    run.stop.mockImplementation(async () => {
      run.isRunning = false;
      run.streamText = '';
    });
    renderPanel();
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));

    await waitFor(() => expect(run.stop).toHaveBeenCalledTimes(1));
    expect(run.start).not.toHaveBeenCalled();
    const partial = await screen.findByText('Open the member list and');
    expect(partial).toBeTruthy();
    // The kept text is the last answer on screen: its actions are the second row of "Copy answer".
    const copies = screen.getAllByRole('button', { name: 'Copy answer' });
    expect(copies).toHaveLength(2);
    expect(screen.getAllByRole('group', { name: 'Rate this answer' })).toHaveLength(1);
  });

  it('keeps nothing when the run is stopped before any text arrived', async () => {
    run.isRunning = true;
    run.step = { status: 'starting' };
    run.stop.mockImplementation(async () => {
      run.isRunning = false;
    });
    const view = renderPanel();
    await screen.findByText('How do I invite someone?');
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(run.stop).toHaveBeenCalledTimes(1));
    view.rerender(tree());
    await screen.findByRole('button', { name: 'Send' });
    expect(screen.getAllByRole('button', { name: 'Copy answer' })).toHaveLength(1);
  });
});

describe('a run in progress', () => {
  it('shows the step text as a status, the tool steps so far with only the running one shimmering, and no actions under saved answers', async () => {
    const rows = () => [...document.querySelectorAll('[data-slot="chat-tool"]')].map((row) => [row.textContent, row.getAttribute('data-state')]);
    run.isRunning = true;
    run.step = { status: 'tool', label: 'Read page' };
    run.steps = [{ kind: 'tool', id: 't1', name: 'Read page', status: 'running' }];
    const view = renderPanel();
    const log = await screen.findByRole('log');
    expect((await within(log).findByRole('status')).textContent).toContain('Working with Read page…');
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(screen.queryByRole('button', { name: 'Copy answer' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Rate this answer' })).toBeNull();

    run.step = { status: 'tool', label: 'Search pages' };
    run.steps = [
      { kind: 'tool', id: 't1', name: 'Read page', status: 'complete' },
      { kind: 'tool', id: 't2', name: 'Search pages', status: 'running' },
    ];
    view.rerender(tree());
    await waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows().map(([, state]) => state)).toEqual(['output-available', 'input-available']);
    expect(rows()[0]![0]).toContain('Read page');

    run.step = { status: 'writing' };
    run.steps = run.steps.map((step) => ({ ...step, status: 'complete' }) as AssistantStep);
    run.streamText = 'Done searching.';
    view.rerender(tree());
    await screen.findByText('Done searching.');
    expect(rows().map(([, state]) => state)).toEqual(['output-available', 'output-available']);
  });

  it('shows "Reconnecting…" in place of the step text when the connection drops, and no loading spinner anywhere in the panel', async () => {
    run.isRunning = true;
    run.step = { status: 'thinking' };
    run.reconnecting = true;
    renderPanel();
    const status = await within(await screen.findByRole('log')).findByRole('status');
    expect(status.textContent).toContain('Reconnecting…');
    expect(status.textContent).not.toContain('analyzing');
    expect(document.querySelector('.kit-spinner')).toBeNull();
  });

  it('says how it can help when the conversation is empty, and shows a loading status instead while it loads', async () => {
    stubApi({ ...CURRENT_CHAT, messages: [] });
    const view = renderPanel();
    expect(await screen.findByRole('log')).toBeTruthy();
    expect((await screen.findByText('How can I help?')).textContent).toBe('How can I help?');
    expect(screen.queryByRole('status', { name: 'Loading…' })).toBeNull();
    view.unmount();

    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const answer = fetchMock.getMockImplementation() as (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => (String(input).startsWith('/api/assistant/chat') ? new Promise(() => {}) : answer(input, init)));
    render(tree());
    expect(await screen.findByRole('status', { name: 'Loading…' })).toBeTruthy();
  });
});

describe('actions under a saved answer', () => {
  it('copies the answer as raw markdown and says so when the browser refuses', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError')).mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderPanel();
    const copy = await screen.findByRole('button', { name: 'Copy answer' });

    await user.click(copy);
    await screen.findByText("Couldn't copy the answer.");
    expect(writeText).toHaveBeenLastCalledWith('Use **Invite**.');
    expect(document.querySelector('[data-slot="chat-message-actions-copied-icon"]')).toBeNull();

    await user.click(copy);
    await waitFor(() => expect(document.querySelector('[data-slot="chat-message-actions-copied-icon"]')).not.toBeNull());
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('rates with the keyboard: Enter sets the rating, Space on the active one takes it back', async () => {
    const user = userEvent.setup();
    renderPanel();
    const down = await screen.findByRole('button', { name: 'Not helpful' });
    down.focus();

    await user.keyboard('{Enter}');
    await waitFor(() => expect(feedbackPuts()).toHaveLength(1));
    expect(feedbackPuts()[0]).toEqual({ url: `/api/assistant/messages/${ANSWER_ID}/feedback`, body: { rating: 'down' } });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Not helpful' }).getAttribute('aria-pressed')).toBe('true'));

    await user.keyboard(' ');
    await waitFor(() => expect(feedbackPuts()).toHaveLength(2));
    expect(feedbackPuts()[1]!.body).toEqual({ rating: null });
  });

  it('shows no actions under a user message', async () => {
    renderPanel();
    await screen.findByRole('button', { name: 'Copy answer' });
    expect(screen.getAllByRole('button', { name: 'Copy answer' })).toHaveLength(1);
    expect(screen.getAllByRole('group', { name: 'Rate this answer' })).toHaveLength(1);
  });
});

describe('History', () => {
  it('shows the picked conversation, remembers it for the tab, and marks it as current', async () => {
    renderPanel();
    await screen.findByText('How do I invite someone?');
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    const dialog = await screen.findByRole('dialog', { name: 'History' });
    await waitFor(() => expect(within(dialog).getAllByRole('row')).toHaveLength(2));
    expect(within(within(dialog).getByRole('row', { name: /Invites/ })).getByRole('img', { name: 'Current conversation' })).toBeTruthy();
    await userEvent.click(within(dialog).getByRole('row', { name: /Untitled conversation/ }));

    await screen.findByText('How do I export a space?');
    expect(screen.queryByText('How do I invite someone?')).toBeNull();
    expect(sessionStorage.getItem('sotai:assistant:conversationId')).toBe(EARLIER);
    expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    const reopened = await screen.findByRole('dialog', { name: 'History' });
    expect(within(within(reopened).getByRole('row', { name: /Untitled conversation/ })).getByRole('img', { name: 'Current conversation' })).toBeTruthy();
  });

  it('stays on the conversation while a run goes, but still closes the list', async () => {
    run.isRunning = true;
    renderPanel();
    await screen.findByText('How do I invite someone?');
    await userEvent.click(screen.getByRole('button', { name: 'History' }));
    const dialog = await screen.findByRole('dialog', { name: 'History' });
    await userEvent.click(await within(dialog).findByRole('row', { name: /Untitled conversation/ }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull());
    expect(screen.getByText('How do I invite someone?')).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`conversationId=${EARLIER}`))).toBe(false);
    expect(sessionStorage.getItem('sotai:assistant:conversationId')).toBeNull();
  });
});

describe('the panel around the composer', () => {
  it('keeps the draft when minimized and expanded, and Escape closes the panel without clearing it', async () => {
    renderPanel();
    const field = await composer();
    await userEvent.type(field, 'Half a question');
    await userEvent.click(screen.getByRole('button', { name: 'Minimize' }));
    await userEvent.click(screen.getByRole('button', { name: 'Expand' }));
    expect((await composer()).value).toBe('Half a question');

    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect((await composer()).value).toBe('Half a question');
  });

  it('does not take focus when it opens', async () => {
    renderPanel();
    const field = await composer();
    expect(document.activeElement).not.toBe(field);
  });
});
