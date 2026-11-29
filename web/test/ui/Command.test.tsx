// @vitest-environment jsdom
/**
 * The command palette: a dialog with a search box that is an always-expanded combobox over a menu of grouped items.
 * The arrow keys move through the items while the cursor stays in the box, Enter or a click picks one, the clear
 * button empties the box, and Escape or the backdrop closes the palette.
 */
import { createRef, useState } from 'react';
import type { Key } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CommandGroup, CommandItem, CommandPalette } from '../../src/app/ui/Command';

afterEach(cleanup);

const PAGES = [
  { group: 'Recent', id: 'p1', label: 'Work plan' },
  { group: 'Recent', id: 'p2', label: 'Release notes' },
  { group: 'Pages', id: 'p3', label: 'Onboarding guide' },
];

interface PaletteProps {
  onAction?: (key: Key) => void;
  onClose?: () => void;
  initialQuery?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  disabled?: string;
}

function Palette({ onAction = () => {}, onClose = () => {}, initialQuery = '', inputRef, disabled }: PaletteProps) {
  const [query, setQuery] = useState(initialQuery);
  const matching = PAGES.filter((page) => page.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <CommandPalette
      aria-label="Quick switcher"
      inputLabel="Search pages"
      placeholder="Search by title"
      clearLabel="Clear search"
      query={query}
      onQueryChange={setQuery}
      onClose={onClose}
      onAction={onAction}
      icon={<span>S</span>}
      inputRef={inputRef}
      emptyState="No pages"
    >
      {['Recent', 'Pages'].map((group) => matching.some((page) => page.group === group) && (
        <CommandGroup key={group} heading={group}>
          {matching.flatMap((page) => page.group !== group ? [] : [
            <CommandItem key={page.id} id={page.id} textValue={page.label} isDisabled={page.id === disabled}>{page.label}</CommandItem>,
          ])}
        </CommandGroup>
      ))}
    </CommandPalette>
  );
}

const box = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Search pages' });

describe('CommandPalette', () => {
  it('is a named dialog whose search box is an expanded combobox, given to the caller\'s ref', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(<Palette inputRef={inputRef} />);
    const dialog = screen.getByRole('dialog', { name: 'Quick switcher' });
    expect(within(dialog).getByRole('combobox', { name: 'Search pages' })).toBe(box());
    expect(box().getAttribute('aria-expanded')).toBe('true');
    expect(box().placeholder).toBe('Search by title');
    expect(inputRef.current).toBe(box());
    expect(within(dialog).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Work plan', 'Release notes', 'Onboarding guide']);
  });

  it('moves through the items with the arrow keys while the cursor stays in the box, and Enter picks the highlighted one', async () => {
    const onAction = vi.fn();
    render(<Palette onAction={onAction} />);
    box().focus();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}');
    expect(document.activeElement).toBe(box());
    await userEvent.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith('p2');
  });

  it('picks an item on a click', async () => {
    const onAction = vi.fn();
    render(<Palette onAction={onAction} />);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Onboarding guide' }));
    expect(onAction).toHaveBeenCalledExactlyOnceWith('p3');
  });

  it('does not pick a disabled item', async () => {
    const onAction = vi.fn();
    render(<Palette onAction={onAction} disabled="p1" />);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Work plan' }));
    expect(onAction).not.toHaveBeenCalled();
  });

  it('shows the clear button only while the box has text, and the button empties it', async () => {
    render(<Palette />);
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    await userEvent.type(box(), 'plan');
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Work plan']);
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(box().value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
  });

  it('shows the empty state in place of the items when nothing matches', async () => {
    render(<Palette initialQuery="zzz" />);
    const menu = screen.getByRole('menu', { name: 'Quick switcher' });
    expect(menu.textContent).toBe('No pages');
  });

  it('closes on Escape', async () => {
    const onClose = vi.fn();
    render(<Palette onClose={onClose} />);
    box().focus();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
