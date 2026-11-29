// @vitest-environment jsdom
/**
 * The kit SearchField (HeroUI) replaced four native search inputs: the space switcher, the public site search, the
 * graph filter and the form's choice filter. These tests pin what a person typing, a person using a keyboard and a
 * screen reader get, and what reaches the caller's own key handling.
 */
import { createRef, useState } from 'react';
import type { KeyboardEvent, Ref } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import '../i18n/register';
import { Locale } from './Locale';
import { SearchField } from './SearchField';

afterEach(async () => {
  cleanup();
  await i18next.changeLanguage('en');
});

interface HarnessProps {
  initial?: string;
  onChange?: (value: string) => void;
  onParentKey?: (key: string) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
  clearLabel?: string;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}

/** Keeps the typed text like a screen does; the wrapper stands for a dialog that closes on Escape. */
function Harness({ initial = '', onChange, onParentKey, onKeyDown, clearLabel, autoFocus, inputRef }: HarnessProps) {
  const [value, setValue] = useState(initial);

  return (
    <div onKeyDown={(event) => onParentKey?.(event.key)}>
      <SearchField
        aria-label="Search spaces"
        placeholder="Find a space"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
        onKeyDown={onKeyDown}
        clearLabel={clearLabel}
        autoFocus={autoFocus}
        inputRef={inputRef}
      />
    </div>
  );
}

const box = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search spaces' });

const clearButton = () => screen.queryByRole('button', { name: /clear/i });

describe('SearchField', () => {
  it('is a searchbox named by the aria-label the caller passes, with no visible label', () => {
    render(<Harness />);

    expect(box().placeholder).toBe('Find a space');
    expect(document.querySelector('label')).toBeNull();
  });

  it('reports each typed string to the caller and shows it', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await userEvent.type(box(), 'Бета');

    expect(onChange.mock.calls.map(([value]) => value)).toEqual(['Б', 'Бе', 'Бет', 'Бета']);
    expect(box().value).toBe('Бета');
  });

  it('shows the clear button only while there is text', async () => {
    render(<Harness />);
    expect(clearButton()).toBeNull();

    await userEvent.type(box(), 'a');
    expect(clearButton()).toBeTruthy();

    await userEvent.clear(box());
    expect(clearButton()).toBeNull();
  });

  it('empties the field from the clear button, reports the empty string and keeps the caret in the field', async () => {
    const onChange = vi.fn();
    render(<Harness initial="Alpha" onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));

    expect(box().value).toBe('');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(document.activeElement).toBe(box());
    expect(clearButton()).toBeNull();
  });

  it('names the clear button with the caller label instead of the built-in one', () => {
    render(<Harness initial="Alpha" clearLabel="Очистити пошук" />);

    expect(screen.getByRole('button', { name: 'Очистити пошук' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  });

  it('names the built-in clear button in the interface language', async () => {
    await i18next.changeLanguage('ru');
    render(
      <Locale>
        <Harness initial="Alpha" />
      </Locale>,
    );

    const name = screen.getByRole('button').getAttribute('aria-label');
    expect(name).toBeTruthy();
    expect(name).not.toBe('Clear search');
    expect(name).toMatch(/[\u0400-\u04FF]/); // Cyrillic
  });

  it('Escape with text empties the field and stays inside it; Escape on the empty field goes on to the parent', async () => {
    const onChange = vi.fn();
    const onParentKey = vi.fn();
    render(<Harness initial="Alpha" onChange={onChange} onParentKey={onParentKey} />);
    box().focus();

    await userEvent.keyboard('{Escape}');

    expect(box().value).toBe('');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(onParentKey).not.toHaveBeenCalledWith('Escape'); // the dialog stays open

    await userEvent.keyboard('{Escape}');

    expect(onParentKey).toHaveBeenCalledWith('Escape'); // now the dialog may close
  });

  it('hands ArrowDown, ArrowUp and Enter to the caller, who can keep the caret from moving', async () => {
    const seen: Array<{ key: string; defaultPrevented: boolean }> = [];
    render(
      <Harness
        initial="inst"
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') event.preventDefault();
          seen.push({ key: event.key, defaultPrevented: event.defaultPrevented });
        }}
      />,
    );
    box().focus();

    await userEvent.keyboard('{ArrowDown}{ArrowUp}{Enter}');

    expect(seen).toEqual([
      { key: 'ArrowDown', defaultPrevented: true },
      { key: 'ArrowUp', defaultPrevented: true },
      { key: 'Enter', defaultPrevented: false },
    ]);
    expect(box().value).toBe('inst');
  });

  it('exposes the real input element through inputRef', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(<Harness inputRef={inputRef} />);

    expect(inputRef.current).toBe(box());
  });

  it('focuses the input on mount with autoFocus, and not without it', () => {
    const { unmount } = render(<Harness autoFocus />);
    expect(document.activeElement).toBe(box());
    unmount();

    render(<Harness />);
    expect(document.activeElement).not.toBe(box());
  });
});
