// @vitest-environment jsdom
/**
 * The History button of the chat: opens a named dialog with one row per earlier conversation, marks the one on
 * screen, and choosing a row (click or keyboard) reports it and closes the dialog.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ChatHistory, type ChatHistoryProps } from './ChatHistory';

afterEach(cleanup);

const ITEMS = [
  { id: 'c3', title: 'Invite a teammate', meta: '30 Oct 2026' },
  { id: 'c2', title: 'Untitled conversation', meta: '28 Oct 2026' },
  { id: 'c1', title: 'Export a space to PDF', meta: '12 Oct 2026' },
];

function renderHistory(props: Partial<ChatHistoryProps> = {}) {
  const onSelect = vi.fn();
  render(
    <ChatHistory
      trigger={<span>H</span>}
      label="History"
      items={ITEMS}
      activeId="c2"
      currentLabel="Current conversation"
      emptyText="No conversations yet."
      loadingText="Loading…"
      loading={false}
      onSelect={onSelect}
      {...props}
    />,
  );

  return onSelect;
}

async function openHistory() {
  await userEvent.click(screen.getByRole('button', { name: 'History' }));

  return screen.findByRole('dialog', { name: 'History' });
}

describe('ChatHistory', () => {
  it('lists the conversations in the order given, with their dates, and marks only the one on screen', async () => {
    renderHistory();
    const dialog = await openHistory();
    const rows = within(dialog).getAllByRole('row');
    expect(rows.map((row) => row.textContent)).toEqual(['Invite a teammate30 Oct 2026', 'Untitled conversation28 Oct 2026', 'Export a space to PDF12 Oct 2026']);
    expect(within(dialog).getAllByRole('img', { name: 'Current conversation' })).toHaveLength(1);
    expect(within(rows[1]!).getByRole('img', { name: 'Current conversation' })).toBeTruthy();
  });

  it('selects the clicked conversation and closes the dialog', async () => {
    const onSelect = renderHistory();
    const dialog = await openHistory();
    await userEvent.click(within(dialog).getByRole('row', { name: /Export a space to PDF/ }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('c1');
    expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull();
  });

  it('selects with the keyboard: arrow keys move between rows, Enter chooses', async () => {
    const onSelect = renderHistory();
    await openHistory();
    const rows = screen.getAllByRole('row');
    rows[0]!.focus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(onSelect).toHaveBeenCalledWith('c2');
    expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull();
  });

  it('closes on Escape without selecting anything', async () => {
    const onSelect = renderHistory();
    await openHistory();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'History' })).toBeNull();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows the empty note instead of a list when there are no conversations', async () => {
    renderHistory({ items: [] });
    const dialog = await openHistory();
    expect(within(dialog).getByText('No conversations yet.')).toBeTruthy();
    expect(within(dialog).queryByRole('row')).toBeNull();
  });

  it('shows the loading note, not the list or the empty note, while the list loads', async () => {
    renderHistory({ loading: true, items: ITEMS });
    const dialog = await openHistory();
    expect(within(dialog).getByText('Loading…')).toBeTruthy();
    expect(within(dialog).queryByText('No conversations yet.')).toBeNull();
    expect(within(dialog).queryByRole('row')).toBeNull();
  });
});
