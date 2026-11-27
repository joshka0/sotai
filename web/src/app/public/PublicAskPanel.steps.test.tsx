// @vitest-environment jsdom
/**
 * The public "Ask AI" panel shows a visitor the tools the assistant used (ADR 0027): each tool's name and input, live
 * and in a restored conversation. The server sends a public visitor no result and no reasoning; the panel shows no
 * result section for such a step. fetch is the only stub.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import type { PublicSiteInfo } from '@shared/contracts';

vi.mock('../../markdown', () => ({
  Markdown: ({ markdown }: { markdown: string }) => <div data-testid="answer">{markdown}</div>,
}));

const { PublicAskPanel } = await import('./PublicAskPanel');

const SITE: PublicSiteInfo = {
  space: 'docs',
  name: 'Docs',
  allowDownload: false,
  allowAssistant: true,
  mode: 'path',
  homePageId: 'p1',
  instanceUrl: 'https://sotai.example.com',
  title: null,
  tagline: null,
  lang: null,
  logoUrl: null,
  faviconUrl: null,
  cssUrl: null,
  canonicalBase: 'https://sotai.example.com/public/docs',
  indexing: true,
};

const RUNS_URL = '/api/public/spaces/docs/assistant/runs';

const STORAGE_KEY = 'sotai:public-ask:docs';

const encoder = new TextEncoder();

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function liveStream() {
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const body = new ReadableStream<Uint8Array>({ start: (c) => (controller = c) });

  return {
    response: () => new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } }),
    send: (event: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`)),
    close: () => controller.close(),
  };
}

const toolRows = () => [...document.querySelectorAll<HTMLElement>('[data-slot="chat-tool"]')];

const reasoningTriggers = () => screen.queryAllByRole('button', { name: /^Reasoning/ });

async function openPanel() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ask AI about this space' }));

  return (await screen.findByRole('textbox')) as HTMLTextAreaElement;
}

function renderPanel() {
  return render(
    <MemoryRouter>
      <PublicAskPanel site={SITE} />
    </MemoryRouter>,
  );
}

describe('tools in the public Ask AI panel', () => {
  it('AS34 shows a tool row with its name and input while the answer streams, with no result section', async () => {
    const events = liveStream();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: unknown) => {
        const url = String(input);

        if (url === RUNS_URL) return json(202, { runId: 'run-1', conversationId: 'conv-1', guestToken: 'tok-1' });

        if (url === `${RUNS_URL}/run-1/events?since=0&guestToken=tok-1`) return events.response();

        return json(404, { error: 'not found' });
      }),
    );
    renderPanel();
    const field = await openPanel();
    await userEvent.type(field, 'How do I install it?{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy());

    events.send({ seq: 1, type: 'step', step: { kind: 'tool', id: 'toolu-1', name: 'sotai_search_pages', status: 'running', input: '{"query":"install"}' } });
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    expect(toolRows()[0]!.getAttribute('data-state')).toBe('input-available');

    // The finished step has the same id and, for a public visitor, still no output: one row, finished, input only.
    events.send({ seq: 2, type: 'step', step: { kind: 'tool', id: 'toolu-1', name: 'sotai_search_pages', status: 'complete', input: '{"query":"install"}' } });
    await waitFor(() => expect(toolRows()[0]!.getAttribute('data-state')).toBe('output-available'));
    expect(toolRows()).toHaveLength(1);

    await userEvent.click(toolRows()[0]!.querySelector('button')!);
    expect(toolRows()[0]!.querySelector('[data-slot="chat-tool-args"]')!.textContent).toContain('install');
    expect(toolRows()[0]!.querySelector('[data-slot="chat-tool-result"]')).toBeNull();
    expect(reasoningTriggers()).toHaveLength(0);
  });

  it('AS34 shows the tool rows of an answer in a restored conversation, above the answer', async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ conversationId: 'conv-1', guestToken: 'tok-1' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: unknown) => {
        if (String(input) !== '/api/public/spaces/docs/assistant/conversations/conv-1?guestToken=tok-1') return json(404, { error: 'not found' });

        return json(200, {
          messages: [
            { id: 'm1', role: 'user', content: 'How do I install it?', createdAt: '2026-10-13T10:00:00Z' },
            {
              id: 'm2',
              role: 'assistant',
              content: 'Install with npm.',
              createdAt: '2026-10-13T10:00:01Z',
              steps: [{ kind: 'tool', id: 'toolu-1', name: 'sotai_search_pages', status: 'complete', input: '{"query":"install"}' }],
            },
            { id: 'm3', role: 'user', content: 'And on Windows?', createdAt: '2026-10-13T10:01:00Z' },
            { id: 'm4', role: 'assistant', content: 'The same.', createdAt: '2026-10-13T10:01:01Z' },
          ],
          activeRunId: null,
        });
      }),
    );
    renderPanel();
    await openPanel();
    const answers = await screen.findAllByTestId('answer');
    expect(answers.map((a) => a.textContent)).toEqual(['Install with npm.', 'The same.']);
    expect(toolRows()).toHaveLength(1);
    expect(toolRows()[0]!.textContent).toContain('sotai_search_pages');
    expect(toolRows()[0]!.compareDocumentPosition(answers[0]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(toolRows()[0]!.compareDocumentPosition(answers[1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(reasoningTriggers()).toHaveLength(0);
  });
});
