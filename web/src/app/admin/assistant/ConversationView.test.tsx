// @vitest-environment jsdom
/**
 * One audited conversation on the chat kit messages: each message with its date and space, the rating mark only on
 * assistant answers, survey and unanswered notes right after the message they belong to, and nothing to edit.
 * Complements the dialog case in AssistantAnalytics.test.tsx.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AdminAssistantConversationDetail } from '@shared/contracts';
import { ConversationView } from './ConversationView';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const C1 = '9a1c1f0e-2b6e-4f7b-9d2a-1c1c1c1c1c11';

const OLHA = { id: 'u1', name: 'Olha', email: 'olha@t.local' };

const DETAIL: AdminAssistantConversationDetail = {
  conversationId: C1,
  user: OLHA,
  title: 'Contractor access',
  model: 'auto',
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:10:00.000Z',
  messages: [
    // A user message carrying a rating would be a data error; the view must not draw it as a rating of the answer.
    { id: 'm1', role: 'user', content: 'Can guests see <b>one</b> folder?', createdAt: '2026-10-01T10:01:00.000Z', feedback: 'up', space: 'eng', spaceName: 'Engineering' },
    { id: 'm2', role: 'assistant', content: 'I could **not** find that.', createdAt: '2026-10-01T10:02:30.000Z', feedback: 'down', space: 'eng', spaceName: 'Engineering' },
    { id: 'm3', role: 'user', content: 'Thanks anyway', createdAt: '2026-10-01T10:05:00.000Z', feedback: null, space: 'eng', spaceName: 'Engineering' },
    { id: 'm4', role: 'assistant', content: 'You are welcome.', createdAt: '2026-10-01T10:05:05.000Z', feedback: 'up', space: 'eng', spaceName: 'Engineering' },
  ],
  surveys: [{ afterMessageId: 'm2', answer: 'not_solved', comment: 'No folder-level rights', createdAt: '2026-10-01T10:03:00.000Z' }],
  unanswered: [],
  hiddenMessages: 0,
};

function jsonResponse(body: unknown, status = 200): Response {
  return { ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) } as Response;
}

function renderView() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input).split('?')[0];

      if (path === `/api/admin/assistant/conversations/${C1}`) return jsonResponse(DETAIL);

      if (path === `/api/admin/assistant/conversations/${C1}/views`) return jsonResponse({ items: [], total: 0 });

      return jsonResponse({ error: 'not found' }, 404);
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ConversationView conversationId={C1} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ConversationView messages', () => {
  it('rates only assistant answers, keeps the question text as text, and places the survey note after the answer it follows', async () => {
    renderView();
    const question = (await screen.findByText(/Can guests see/)).closest('div[class*="flex"]')!;
    expect(question.textContent).toContain('Can guests see <b>one</b> folder?');
    expect(document.querySelector('b')).toBeNull();

    // One mark "Helpful" (answer m4) and one "Not helpful" (answer m2); the rated-up user message m1 shows none.
    expect(screen.getAllByText('Helpful')).toHaveLength(1);
    expect(screen.getAllByText('Not helpful')).toHaveLength(1);

    const text = document.body.textContent ?? '';
    const order = ['I could not find that.', 'Survey: Not solved', 'Thanks anyway', 'You are welcome.'].map((part) => text.indexOf(part));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('is read-only and draws no busy spinner', async () => {
    renderView();
    await screen.findByText('Thanks anyway');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy answer' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Helpful answer' })).toBeNull();
    expect(document.querySelector('.kit-spinner')).toBeNull();
  });
});
