// @vitest-environment jsdom
/**
 * The two analytics tables are grids: a row of the conversations list opens its dialog (once, by click or Enter),
 * the unanswered list opens it only from its link, and the cells show a dash where there is nothing to show.
 */
import { useEffect } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18next from 'i18next';
import type { AdminAssistantConversationRow, AdminAssistantUnansweredItem } from '@shared/contracts';
import { AssistantAnalytics } from './AssistantAnalytics';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const OLHA = { id: 'u-olha', name: 'Olha', email: 'olha@t.local' };

const C1 = '11111111-1111-4111-8111-111111111111';

const C2 = '22222222-2222-4222-8222-222222222222';

const LONG_ANSWER_REQUEST = 'Can a contractor see only one space and none of the others? '.repeat(4).trim();

const ROWS: AdminAssistantConversationRow[] = [
  {
    conversationId: C1,
    user: OLHA,
    space: 'eng',
    spaceName: 'Engineering',
    firstQuestion: 'How do I share one folder?',
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:10:00.000Z',
    questions: 4,
    likes: 2,
    dislikes: 1,
    surveys: { solved: 1, partly: 0, notSolved: 0 },
    unanswered: 2,
  },
  {
    conversationId: C2,
    user: OLHA,
    space: null,
    spaceName: null,
    firstQuestion: 'Where is the trash?',
    createdAt: '2026-09-30T10:00:00.000Z',
    updatedAt: '2026-09-30T10:05:00.000Z',
    questions: 1,
    likes: 0,
    dislikes: 0,
    surveys: { solved: 0, partly: 0, notSolved: 0 },
    unanswered: 0,
  },
];

const UNANSWERED: AdminAssistantUnansweredItem[] = [
  {
    id: 'r1',
    conversationId: C1,
    user: OLHA,
    space: 'eng',
    spaceName: 'Engineering',
    pageId: null,
    question: LONG_ANSWER_REQUEST,
    userQuestion: null,
    reason: 'no_answer',
    missing: null,
    createdAt: '2026-10-01T10:02:00.000Z',
  },
];

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, json: () => Promise.resolve(body) } as Response;
}

/** `slowOffset`: a list request for this offset never answers, so the page shows what it held before. */
function stubApi(options: { total?: number; slowOffset?: number } = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const [path, query = ''] = String(input).split('?');
      const params = new URLSearchParams(query);
      const base = { spaces: [], users: [OLHA], scope: 'instance' };

      if (path === '/api/admin/assistant/access') return Promise.resolve(jsonResponse({ scope: 'instance', spaces: [] }));

      if (options.slowOffset !== undefined && params.get('offset') === String(options.slowOffset)) return new Promise<Response>(() => undefined);

      if (path === '/api/admin/assistant/conversations') return Promise.resolve(jsonResponse({ ...base, items: ROWS, total: options.total ?? ROWS.length }));

      if (path === '/api/admin/assistant/unanswered') return Promise.resolve(jsonResponse({ ...base, items: UNANSWERED, total: UNANSWERED.length }));

      return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({ error: 'not found' }) } as Response);
    }),
  );
}

/** Every location the router visits, in order: one entry per navigation, so a double open shows. */
function renderPage(initialEntry: string) {
  const visited: string[] = [];

  function Visits() {
    const location = useLocation();
    useEffect(() => {
      visited.push(`${location.pathname}${location.search}`);
    }, [location]);

    return null;
  }

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Visits />
        <AssistantAnalytics />
      </MemoryRouter>
    </QueryClientProvider>,
  );

  return visited;
}

const DIALOG_OF_C1 = `/admin/assistant?tab=conversations&conversation=${C1}`;

describe('Conversations grid', () => {
  it('is a grid named "Conversations" with the eight columns in order, the first question as the row header', async () => {
    stubApi();
    renderPage('/admin/assistant');
    const grid = await screen.findByRole('grid', { name: 'Conversations' });

    expect(within(grid).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Date', 'User', 'Space', 'First question', 'Questions', 'Ratings', 'Survey', 'Unanswered',
    ]);
    expect(within(grid).getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual(['How do I share one folder?', 'Where is the trash?']);
  });

  it('opens the dialog once when you click a cell of the row, and the history entry is a single one', async () => {
    stubApi();
    const visited = renderPage('/admin/assistant');
    const grid = await screen.findByRole('grid', { name: 'Conversations' });

    await userEvent.click(within(grid).getAllByRole('gridcell', { name: /olha@t.local/ })[0]!);

    await waitFor(() => expect(visited.at(-1)).toBe(DIALOG_OF_C1));
    expect(visited.filter((entry) => entry === DIALOG_OF_C1)).toHaveLength(1);
  });

  it('opens the dialog once when you click the first-question link, not once for the link and once for the row', async () => {
    stubApi();
    const visited = renderPage('/admin/assistant');

    await userEvent.click(await screen.findByRole('link', { name: 'How do I share one folder?' }));

    await waitFor(() => expect(visited.at(-1)).toBe(DIALOG_OF_C1));
    expect(visited.filter((entry) => entry === DIALOG_OF_C1)).toHaveLength(1);
  });

  it('leaves the list where it is on a Ctrl-click on the link (the browser opens the new tab)', async () => {
    stubApi();
    const visited = renderPage('/admin/assistant');
    const link = await screen.findByRole('link', { name: 'How do I share one folder?' });

    const user = userEvent.setup(); // one instance, so the held Control key reaches the click
    await user.keyboard('{Control>}');
    await user.click(link);
    await user.keyboard('{/Control}');

    expect(visited).toEqual(['/admin/assistant']);
  });

  it('opens the dialog when Enter is pressed on a focused row', async () => {
    stubApi();
    const visited = renderPage('/admin/assistant');
    const grid = await screen.findByRole('grid', { name: 'Conversations' });
    const row = within(grid).getAllByRole('row')[1]!; // [0] is the header row

    row.focus();
    await userEvent.keyboard('{Enter}');

    await waitFor(() => expect(visited.at(-1)).toBe(DIALOG_OF_C1));
  });

  it('shows a dash for no unanswered reports and for no survey answers, and the count where there is one', async () => {
    stubApi();
    renderPage('/admin/assistant');
    const grid = await screen.findByRole('grid', { name: 'Conversations' });
    const [withData, empty] = within(grid).getAllByRole('row').slice(1);

    expect(within(withData!).queryByText('—')).toBeNull();
    expect(within(withData!).getByText('Solved 1')).toBeTruthy();
    const cells = within(empty!).getAllByRole('gridcell'); // the first question is the row header, not a gridcell
    expect([cells[5]!.textContent, cells[6]!.textContent]).toEqual(['—', '—']); // Survey, Unanswered
  });

  it('keeps the rows on screen while the next page loads, and renders no grid when there are no rows', async () => {
    stubApi({ total: 120, slowOffset: 50 });
    renderPage('/admin/assistant');
    await screen.findByRole('grid', { name: 'Conversations' });

    fireEvent.click(screen.getByRole('button', { name: /Next/ }));

    await waitFor(() => expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes('offset=50'))).toBe(true));
    expect(screen.getByRole('grid', { name: 'Conversations' })).toBeTruthy();
    expect(screen.getByText('Where is the trash?')).toBeTruthy();
    cleanup();

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) =>
        Promise.resolve(jsonResponse(String(input).includes('/access') ? { scope: 'instance', spaces: [] } : { items: [], total: 0, spaces: [], users: [], scope: 'instance' })),
      ),
    );
    renderPage('/admin/assistant');
    await screen.findByText('No conversations yet.');
    expect(screen.queryByRole('grid')).toBeNull();
  });
});

describe('Unanswered grid', () => {
  it('is a grid named "Questions without an answer"; the last column is named by its link, not by a visible title', async () => {
    stubApi();
    renderPage('/admin/assistant?tab=unanswered');
    const grid = await screen.findByRole('grid', { name: 'Questions without an answer' });

    expect(within(grid).getAllByRole('columnheader').map((header) => header.textContent)).toEqual([
      'Date', 'User', 'Space', 'Question', 'Reason', "What's missing", 'Open conversation',
    ]);
    expect(within(grid).getByRole('link', { name: 'Open conversation' }).getAttribute('href')).toBe(DIALOG_OF_C1);
  });

  it('does not open anything from the row: only the "Open conversation" link navigates', async () => {
    stubApi();
    const visited = renderPage('/admin/assistant?tab=unanswered');
    const grid = await screen.findByRole('grid', { name: 'Questions without an answer' });
    const row = within(grid).getAllByRole('row')[1]!;

    await userEvent.click(within(row).getByText('No answer'));
    row.focus();
    await userEvent.keyboard('{Enter}');
    expect(visited).toEqual(['/admin/assistant?tab=unanswered']);

    await userEvent.click(within(row).getByRole('link', { name: 'Open conversation' }));
    await waitFor(() => expect(visited.at(-1)).toBe(DIALOG_OF_C1));
  });

  it('shows a dash where the assistant named nothing missing, and clamps a long question with the whole text on hover', async () => {
    stubApi();
    renderPage('/admin/assistant?tab=unanswered');
    const grid = await screen.findByRole('grid', { name: 'Questions without an answer' });

    expect(within(within(grid).getAllByRole('row')[1]!).getByText('—')).toBeTruthy();
    const question = within(grid).getByTitle(LONG_ANSWER_REQUEST);
    expect(question.className).toContain('line-clamp-4');
  });
});
