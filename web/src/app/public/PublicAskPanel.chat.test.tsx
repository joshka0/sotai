// @vitest-environment jsdom
/**
 * The public "Ask AI" panel on the chat kit parts, at the fetch boundary: what Enter, Shift+Enter, an
 * input-method Enter and Stop send, the header button while an answer streams, the sheet closing when a visitor
 * follows a link on a phone, the error row, and where the cursor goes. Complements PublicAskPanel.test.tsx.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import i18next from 'i18next';
import type { PublicSiteInfo } from '@shared/contracts';

vi.mock('../../markdown', () => ({
  Markdown: ({ markdown }: { markdown: string }) => (
    <div data-testid="answer">
      {markdown} <a data-sotai-nav href="/public/docs/p/p2" onClick={(event) => event.preventDefault()}>Guide</a>
    </div>
  ),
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

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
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

/** A server that accepts a question and streams the events the test feeds by hand. */
function stubServer() {
  const events = liveStream();
  const requests: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: unknown, init?: RequestInit) => {
      const url = String(input);
      requests.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });

      if (url === RUNS_URL) return json(202, { runId: 'run-1', conversationId: 'conv-1', guestToken: 'tok-1' });

      if (url === `${RUNS_URL}/run-1/events?since=0&guestToken=tok-1`) return events.response();

      if (url === `${RUNS_URL}/run-1/stop`) return json(200, { stopped: true });

      return json(404, { error: 'not found' });
    }),
  );

  return { events, questions: () => requests.filter((r) => r.url === RUNS_URL), requests };
}

function renderPanel() {
  return render(
    <MemoryRouter>
      <PublicAskPanel site={SITE} />
    </MemoryRouter>,
  );
}

async function openPanel() {
  fireEvent.click(await screen.findByRole('button', { name: 'Ask AI about this space' }));

  return (await screen.findByRole('textbox', { name: 'Ask a question about this site…' })) as HTMLTextAreaElement;
}

describe('sending a question', () => {
  it('sends the trimmed question once on Enter; Shift+Enter makes a new line and sends nothing', async () => {
    const server = stubServer();
    renderPanel();
    const input = await openPanel();
    await userEvent.type(input, '  How do I install it?{Shift>}{Enter}{/Shift}On macOS  ');
    expect(server.questions()).toHaveLength(0);
    expect(input.value).toBe('  How do I install it?\nOn macOS  ');

    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(server.questions()).toHaveLength(1));
    expect(server.questions()[0]!.body).toEqual({ message: 'How do I install it?\nOn macOS' });
    expect(input.value).toBe('');
  });

  it('does not send on the Enter that confirms an input-method composition', async () => {
    const server = stubServer();
    renderPanel();
    const input = await openPanel();
    fireEvent.change(input, { target: { value: 'どうやってインストールしますか' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 });
    expect(server.questions()).toHaveLength(0);
    expect(input.value).toBe('どうやってインストールしますか');
  });

  it('accepts at most 4000 characters, the server cap', async () => {
    stubServer();
    renderPanel();
    expect((await openPanel()).maxLength).toBe(4000);
  });

  it('sends nothing for a whitespace-only question', async () => {
    const server = stubServer();
    renderPanel();
    const input = await openPanel();
    await userEvent.type(input, '   {Enter}');
    expect(server.questions()).toHaveLength(0);
  });
});

describe('while an answer streams', () => {
  it('shows the step text, keeps the header button named the same without its icon, and Stop keeps the partial text and tells the server', async () => {
    const server = stubServer();
    renderPanel();
    const button = screen.getByRole('button', { name: 'Ask AI about this space' });
    expect(button.querySelector('.lucide-sparkles')).not.toBeNull();
    const input = await openPanel();
    await userEvent.type(input, 'How do I install it?{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy());

    server.events.send({ seq: 1, type: 'status', status: 'thinking' });
    server.events.send({ seq: 2, type: 'delta', text: 'Install with' });
    expect(await screen.findByText('Install with')).toBeTruthy();
    expect(screen.getAllByText('The agent is analyzing the request…').length).toBeGreaterThan(0);
    expect(button.querySelector('.lucide-sparkles')).toBeNull();
    expect(button.getAttribute('aria-label')).toBe('Ask AI about this space');
    expect(document.querySelector('.kit-spinner')).toBeNull();
    // Enter during the answer sends no second question.
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(server.questions()).toHaveLength(1);

    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(server.requests.some((r) => r.url === `${RUNS_URL}/run-1/stop`)).toBe(true));
    expect(server.requests.find((r) => r.url === `${RUNS_URL}/run-1/stop`)!.body).toEqual({ guestToken: 'tok-1' });
    expect(server.questions()).toHaveLength(1);
    expect((await screen.findByTestId('answer')).textContent).toContain('Install with');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull());
    expect(button.querySelector('.lucide-sparkles')).not.toBeNull();
  });

  it('moves the cursor into the field when the panel opens and again once the answer is complete', async () => {
    const server = stubServer();
    renderPanel();
    const input = await openPanel();
    await waitFor(() => expect(document.activeElement).toBe(input));

    await userEvent.type(input, 'Anything?{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy());
    input.blur();
    server.events.send({ seq: 1, type: 'complete', conversationId: 'conv-1', message: { id: 'm2', role: 'assistant', content: 'Yes.', createdAt: '2026-10-13T10:00:00Z' } });
    server.events.close();
    await screen.findByTestId('answer');
    await waitFor(() => expect(document.activeElement).toBe(input));
  });
});

describe('links in answers and errors', () => {
  async function answered() {
    const server = stubServer();
    renderPanel();
    const input = await openPanel();
    await userEvent.type(input, 'Where is the guide?{Enter}');
    await waitFor(() => expect(server.questions()).toHaveLength(1));
    server.events.send({ seq: 1, type: 'complete', conversationId: 'conv-1', message: { id: 'm2', role: 'assistant', content: 'See the guide.', createdAt: '2026-10-13T10:00:00Z' } });
    server.events.close();

    return screen.findByRole('link', { name: 'Guide' });
  }

  it('closes the sheet when a visitor follows a link to a page of the site on a phone-sized screen', async () => {
    window.matchMedia = ((query: string) => ({ matches: query === '(max-width: 767px)', media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    await userEvent.click(await answered());
    expect(screen.queryByRole('dialog', { name: 'Ask AI' })).toBeNull();
  });

  it('leaves the sheet open beside the page on a wide screen', async () => {
    window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia;
    await userEvent.click(await answered());
    expect(screen.getByRole('dialog', { name: 'Ask AI' })).toBeTruthy();
  });

  it('shows a failed question as an alert that the visitor can close', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(429, { error: 'too many questions' }, { 'Retry-After': '600' })));
    renderPanel();
    const input = await openPanel();
    await userEvent.type(input, 'Anything?{Enter}');
    const alert = await screen.findByRole('alert');
    await userEvent.click(within(alert).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('alert')).toBeNull();
    // The question came back into the field and stays there.
    expect(input.value).toBe('Anything?');
  });
});
