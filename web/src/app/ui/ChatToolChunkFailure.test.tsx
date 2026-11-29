// @vitest-environment jsdom
/**
 * The tool row loads as its own chunk (`./ChatToolRow`, Pro ChatTool with shiki). When that import fails (offline, a
 * deploy that removed the file) the panel must keep working and show the tool's name as text; a stale-chunk failure
 * reloads the page once per chunk per minute (stale-chunk.ts), like every other lazy chunk.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

const captureError = vi.hoisted(() => vi.fn<(e: unknown) => string | undefined>(() => undefined));

vi.mock('../../sentry', async (orig) => ({ ...(await orig<typeof import('../../sentry')>()), captureError }));

const LABELS = { input: 'Input', result: 'Result', error: 'Error', truncated: 'Cut to fit' };

let reload: ReturnType<typeof vi.fn>;

beforeEach(() => {
  sessionStorage.clear();
  captureError.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  reload = vi.fn();
  Object.defineProperty(window, 'location', { value: { ...window.location, reload }, writable: true });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.doUnmock('./ChatToolRow');
  vi.resetModules();
});

/** A fresh copy of the kit whose tool-row chunk fails with `error`, with fresh stale-chunk bookkeeping. */
async function kitWithBrokenChunk(error: Error) {
  vi.resetModules();
  // A mock factory that throws is wrapped by vitest, which loses the message; reading `default` fails with it intact.
  vi.doMock('./ChatToolRow', () => ({
    get default(): never {
      throw error;
    },
  }));

  return import('./Chat');
}

function Conversation({ ToolCall, ChatLog, AssistantMessage }: Awaited<ReturnType<typeof kitWithBrokenChunk>>) {
  const [draft, setDraft] = useState('');

  return (
    <div>
      <ChatLog scrollLabel="Scroll to the latest message">
        <AssistantMessage>
          <p>Looking at the pages.</p>
          <ToolCall name="Read page" state="complete" labels={LABELS} />
          <ToolCall name="Search pages" state="running" labels={LABELS} />
        </AssistantMessage>
      </ChatLog>
      <input aria-label="Draft" value={draft} onChange={(event) => setDraft(event.target.value)} />
    </div>
  );
}

// Each test imports a fresh copy of the kit (and Pro's chat parts), which is slow on a cold transform cache.
describe('a tool row whose chunk cannot load', { timeout: 30_000 }, () => {
  it('AS30 shows each tool name as text inside the conversation, which stays usable, and does not reload for an ordinary error', async () => {
    const kit = await kitWithBrokenChunk(new Error('Unexpected token in ChatToolRow'));
    render(<Conversation {...kit} />);

    expect(await screen.findByText('Read page')).toBeTruthy();
    expect(screen.getByText('Search pages')).toBeTruthy();
    expect(screen.getByText('Looking at the pages.')).toBeTruthy();
    expect(screen.getByRole('log')).toBeTruthy();
    expect(document.querySelector('[data-slot="chat-tool"]')).toBeNull();
    await userEvent.type(screen.getByRole('textbox', { name: 'Draft' }), 'still typing');
    expect((screen.getByRole('textbox', { name: 'Draft' }) as HTMLInputElement).value).toBe('still typing');
    expect(reload).not.toHaveBeenCalled();
  });

  it('AS30 reloads the page once for a stale chunk, still shows the names, and does not reload again within the minute', async () => {
    const kit = await kitWithBrokenChunk(new Error('Failed to fetch dynamically imported module: https://sotai.example/assets/ChatToolRow-abc12345.js'));
    const view = render(<Conversation {...kit} />);

    expect(await screen.findByText('Read page')).toBeTruthy();
    expect(screen.getByText('Search pages')).toBeTruthy();
    // Both rows failed on the same chunk; the page is asked to reload once.
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));

    view.unmount();
    render(<Conversation {...kit} />);
    expect(await screen.findByText('Read page')).toBeTruthy();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
