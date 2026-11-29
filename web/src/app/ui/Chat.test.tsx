// @vitest-environment jsdom
/**
 * The chat kit parts: the copy button (clipboard, check mark for two seconds, failure), the status line, the tool
 * rows, and the message log (a `log` region; user text stays text; streaming text is not announced piece by piece).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AnswerAction, AnswerActions, AssistantMessage, ChatLoading, ChatLog, ChatStatus, CopyAction, Reasoning, ToolCall, UserMessage } from './Chat';

const LABELS = { input: 'Input', result: 'Result', error: 'Error', truncated: 'Cut to fit: the full value was longer.' };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function stubClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
}

const checkMark = () => document.querySelector('[data-slot="chat-message-actions-copied-icon"]');

const copyIcon = () => document.querySelector('[data-slot="chat-message-actions-copy-icon"]');

describe('CopyAction', () => {
  it('puts the given markdown text on the clipboard and shows a check mark for two seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    // user-event installs its own clipboard on setup, so the stub comes after it.
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const writeText = vi.fn(async () => {});
    stubClipboard(writeText);
    const onError = vi.fn();
    render(<CopyAction label="Copy answer" text={'Use **Invite** in `Settings`.'} onError={onError} />);
    expect(checkMark()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Copy answer' }));
    expect(writeText).toHaveBeenCalledExactlyOnceWith('Use **Invite** in `Settings`.');
    expect(checkMark()).not.toBeNull();

    // A second click inside the two seconds restarts the timer: 2.5 s after the first click the mark is still there
    // (the first timer would have cleared it at 2 s; the mark needs a moment to fade out, so wait for that too).
    await act(() => vi.advanceTimersByTimeAsync(1500));
    await user.click(screen.getByRole('button', { name: 'Copy answer' }));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    await act(() => new Promise((resolve) => window.setTimeout(resolve, 600)));
    expect(checkMark()).not.toBeNull();

    await act(() => vi.advanceTimersByTimeAsync(2000));
    await waitFor(() => expect(checkMark()).toBeNull());
    expect(copyIcon()).not.toBeNull();
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports the failure and shows no check mark when the browser refuses the copy', async () => {
    const user = userEvent.setup();
    stubClipboard(async () => {
      throw new DOMException('Document is not focused', 'NotAllowedError');
    });
    const onError = vi.fn();
    render(<CopyAction label="Copy answer" text="Answer" onError={onError} />);
    await user.click(screen.getByRole('button', { name: 'Copy answer' }));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(checkMark()).toBeNull();
  });

  it('reports the failure when the browser has no clipboard', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    const onError = vi.fn();
    render(<CopyAction label="Copy answer" text="Answer" onError={onError} />);
    await user.click(screen.getByRole('button', { name: 'Copy answer' }));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(checkMark()).toBeNull();
  });
});

describe('AnswerActions', () => {
  it('has one Tab stop per action, in the order Copy, Helpful, Not helpful, and the stop is the button itself', async () => {
    const user = userEvent.setup();
    render(
      <AnswerActions>
        <CopyAction label="Copy answer" text="Answer" onError={() => {}} />
        <AnswerAction label="Helpful answer" kind="thumbs-up" pressed={false} onPress={() => {}} />
        <AnswerAction label="Not helpful" kind="thumbs-down" pressed={false} onPress={() => {}} />
      </AnswerActions>,
    );
    const stops: string[] = [];

    for (let i = 0; i < 3; i++) {
      await user.tab();
      const focused = document.activeElement as HTMLElement;
      stops.push(`${focused.tagName.toLowerCase()}:${focused.getAttribute('aria-label') ?? '(no name)'}`);
    }

    expect(stops).toEqual(['button:Copy answer', 'button:Helpful answer', 'button:Not helpful']);
  });

  it('marks the active rating pressed and reports a press', async () => {
    const onPress = vi.fn();
    render(
      <AnswerActions>
        <AnswerAction label="Helpful answer" kind="thumbs-up" pressed onPress={onPress} />
        <AnswerAction label="Not helpful" kind="thumbs-down" pressed={false} onPress={() => {}} />
      </AnswerActions>,
    );
    expect(screen.getByRole('button', { name: 'Helpful answer' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Not helpful' }).getAttribute('aria-pressed')).toBe('false');
    await userEvent.click(screen.getByRole('button', { name: 'Helpful answer' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('ChatStatus and ToolCall', () => {
  it('is a status region that shows the step text, and keeps the shimmer off while reconnecting', () => {
    const { rerender } = render(<ChatStatus>The agent is analyzing the request…</ChatStatus>);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('The agent is analyzing the request…');
    expect(status.className).not.toContain('kit-chat__status--warning');

    rerender(<ChatStatus warning>Reconnecting…</ChatStatus>);
    expect(screen.getByRole('status').className).toContain('kit-chat__status--warning');
    // Without the shimmer there is one copy of the text, not the shimmer's second inert one.
    expect(screen.getAllByText('Reconnecting…')).toHaveLength(1);
  });

  it('shows a tool row as running (shimmer) or done; its trigger is disabled, so there is nothing to open or Tab to', async () => {
    const user = userEvent.setup();

    const { rerender } = render(
      <div>
        <button type="button">before</button>
        <ToolCall name="Read page" state="running" labels={LABELS} />
      </div>,
    );

    // The row loads as its own chunk: it is not there on the first render.
    const running = await screen.findAllByText('Read page');
    // Shimmering text is drawn twice (the second copy is inert); a finished row has one.
    expect(running.length).toBeGreaterThan(1);
    const row = () => document.querySelector('[data-slot="chat-tool"]')!;
    expect(row().getAttribute('data-state')).toBe('input-available');
    const trigger = () => row().querySelector('button') as HTMLButtonElement;
    expect(trigger().disabled).toBe(true);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');

    await user.click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'before' }));
    await user.tab();
    expect(document.activeElement).not.toBe(trigger());

    rerender(
      <div>
        <button type="button">before</button>
        <ToolCall name="Read page" state="complete" labels={LABELS} />
      </div>,
    );
    await waitFor(() => expect(row().getAttribute('data-state')).toBe('output-available'));
    expect(screen.getAllByText('Read page')).toHaveLength(1);
    expect(trigger().disabled).toBe(true);
  });
});

const toolRows = () => [...document.querySelectorAll<HTMLElement>('[data-slot="chat-tool"]')];

const triggerOf = (row: HTMLElement) => row.querySelector('button') as HTMLButtonElement;

const section = (row: HTMLElement, slot: string) => row.querySelector<HTMLElement>(`[data-slot="${slot}"]`);

/** In the document and not inside a closed (hidden) disclosure panel. */
const shown = (element: HTMLElement | null) => element !== null && element.closest('[hidden]') === null;

describe('ToolCall with a step (ADR 0027)', () => {
  it('AS24 opens to the input and the result when the step has either; a step with neither has nothing to open', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <ToolCall name="Read page" state="complete" input={'{"id":"page-7"}'} output="Quarterly plan: ship the invite flow." labels={LABELS} />
        <ToolCall name="List spaces" state="complete" labels={LABELS} />
      </div>,
    );
    await waitFor(() => expect(toolRows()).toHaveLength(2));
    const [withData, without] = toolRows() as [HTMLElement, HTMLElement];

    expect(triggerOf(withData).disabled).toBe(false);
    expect(triggerOf(withData).getAttribute('aria-expanded')).toBe('false');
    expect(shown(section(withData, 'chat-tool-result'))).toBe(false);

    await user.click(triggerOf(withData));
    expect(triggerOf(withData).getAttribute('aria-expanded')).toBe('true');
    expect(shown(section(withData, 'chat-tool-args'))).toBe(true);
    expect(section(withData, 'chat-tool-args')!.textContent).toContain('Input');
    expect(section(withData, 'chat-tool-args')!.textContent).toContain('page-7');
    expect(shown(section(withData, 'chat-tool-result'))).toBe(true);
    expect(section(withData, 'chat-tool-result')!.textContent).toContain('Result');
    expect(section(withData, 'chat-tool-result')!.textContent).toContain('Quarterly plan: ship the invite flow.');

    expect(triggerOf(without).disabled).toBe(true);
    await user.click(triggerOf(without));
    expect(triggerOf(without).getAttribute('aria-expanded')).toBe('false');
  });

  it('AS24 a step with only an input (a running tool, a public tool) opens to the input and has no result section', async () => {
    const user = userEvent.setup();
    render(<ToolCall name="Search pages" state="running" input={'{"query":"invite"}'} labels={LABELS} />);
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    const row = toolRows()[0]!;
    await user.click(triggerOf(row));
    expect(section(row, 'chat-tool-args')!.textContent).toContain('invite');
    expect(section(row, 'chat-tool-result')).toBeNull();
  });

  it('AS25 an error step shows its text in the error section, not as a result', async () => {
    const user = userEvent.setup();
    render(<ToolCall name="Update page" state="error" input={'{"id":"page-7"}'} output="Permission denied: you cannot edit this page." labels={LABELS} />);
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    const row = toolRows()[0]!;
    expect(row.getAttribute('data-state')).toBe('output-error');
    await user.click(triggerOf(row));
    expect(section(row, 'chat-tool-error')!.textContent).toContain('Error');
    expect(section(row, 'chat-tool-error')!.textContent).toContain('Permission denied: you cannot edit this page.');
    expect(section(row, 'chat-tool-result')).toBeNull();
  });

  it('AS26 a truncated step says its value was cut', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ToolCall name="Read page" state="complete" input={'{"id":"page-7"}'} output="A long page" truncated labels={LABELS} />);
    await waitFor(() => expect(toolRows()).toHaveLength(1));
    await user.click(triggerOf(toolRows()[0]!));
    expect(screen.getByText('Cut to fit: the full value was longer.')).toBeTruthy();

    rerender(<ToolCall name="Read page" state="complete" input={'{"id":"page-7"}'} output="A short page" labels={LABELS} />);
    expect(screen.queryByText('Cut to fit: the full value was longer.')).toBeNull();
  });

  it('AS23 shows the running, complete and error states of a step', async () => {
    render(
      <div>
        <ToolCall name="Read page" state="running" labels={LABELS} />
        <ToolCall name="Search pages" state="complete" labels={LABELS} />
        <ToolCall name="Update page" state="error" labels={LABELS} />
      </div>,
    );
    await waitFor(() => expect(toolRows()).toHaveLength(3));
    expect(toolRows().map((row) => row.getAttribute('data-state'))).toEqual(['input-available', 'output-available', 'output-error']);
    // Only the running row shimmers: its name is drawn twice.
    expect(screen.getAllByText('Read page').length).toBeGreaterThan(1);
    expect(screen.getAllByText('Search pages')).toHaveLength(1);
  });

  it('AS35 each row that can open is one Tab stop, a row with nothing to open is none, and Enter and Space open it', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <button type="button">before</button>
        <ToolCall name="Read page" state="complete" input={'{"id":"page-7"}'} output="Plan" labels={LABELS} />
        <ToolCall name="List spaces" state="complete" labels={LABELS} />
        <ToolCall name="Search pages" state="complete" input={'{"query":"invite"}'} output="3 pages" labels={LABELS} />
        <button type="button">after</button>
      </div>,
    );
    await waitFor(() => expect(toolRows()).toHaveLength(3));
    const [first, , third] = toolRows() as [HTMLElement, HTMLElement, HTMLElement];

    // Closed panels are `hidden` (a browser never tabs into them; jsdom would), so list the stops the way a browser sees them.
    const tabStops = [...document.querySelectorAll<HTMLElement>('button, [tabindex]:not([tabindex="-1"])')].filter(
      (element) => !(element as HTMLButtonElement).disabled && element.closest('[hidden]') === null,
    );

    expect(tabStops).toEqual([screen.getByRole('button', { name: 'before' }), triggerOf(first), triggerOf(third), screen.getByRole('button', { name: 'after' })]);

    triggerOf(first).focus();
    await user.keyboard('{Enter}');
    expect(triggerOf(first).getAttribute('aria-expanded')).toBe('true');
    triggerOf(third).focus();
    await user.keyboard(' ');
    expect(triggerOf(third).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('Reasoning', () => {
  it('AS27 is a disclosure that starts closed, whether the run is still going or not, and opens to the reasoning text', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Reasoning label="Reasoning…" text="The invite flow lives in Settings." streaming />);
    const trigger = () => screen.getByRole('button', { name: /^Reasoning/ });
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    expect(shown(screen.queryByText('The invite flow lives in Settings.'))).toBe(false);

    rerender(<Reasoning label="Reasoning" text="The invite flow lives in Settings." streaming={false} />);
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
    await user.click(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(shown(screen.getByText('The invite flow lives in Settings.'))).toBe(true);
  });
});

describe('ChatLog', () => {
  it('is a log region with the jump-down button named by the caller, and a loading placeholder announced as a status', () => {
    render(
      <ChatLog scrollLabel="Scroll to the latest message">
        <ChatLoading label="Loading…" />
      </ChatLog>,
    );
    expect(screen.getByRole('log')).toBeTruthy();
    expect(screen.getByRole('status', { name: 'Loading…' })).toBeTruthy();
    expect(document.querySelector('button[aria-label="Scroll to the latest message"]')).not.toBeNull();
  });

  it('shows what a reader wrote as text with its line breaks kept, and does not announce streaming text piece by piece', () => {
    render(
      <ChatLog scrollLabel="Scroll to the latest message">
        <UserMessage meta="10:00">{'<img src=x onerror=alert(1)>\nSecond line'}</UserMessage>
        <AssistantMessage streaming>Install with</AssistantMessage>
        <AssistantMessage>Done.</AssistantMessage>
      </ChatLog>,
    );
    const log = screen.getByRole('log');
    expect(log.querySelector('img')).toBeNull();
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/).textContent).toBe('<img src=x onerror=alert(1)>\nSecond line');
    expect(screen.getByText('10:00')).toBeTruthy();
    expect(screen.getByText('Install with').closest('[aria-live]')?.getAttribute('aria-live')).toBe('off');
    expect(screen.getByText('Done.').closest('[aria-live="off"]')).toBeNull();
  });
});
