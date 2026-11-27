// @vitest-environment jsdom
/**
 * The kit ToggleButtonGroup carries the editor mode switch, the board View/Edit switch and the new-page kind picker.
 * ModeToggle and BoardModeToggle have their own callers' tests; this file pins the control's own contract.
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToggleButtonGroup } from './ToggleButtonGroup';

const MODES = [
  { value: 'reading', label: 'Reading', title: 'Read the page' },
  { value: 'live', label: 'Live edit', title: 'Edit with the markup hidden' },
  { value: 'source', label: 'Source', title: 'Edit the markdown' },
] as const;

type Mode = (typeof MODES)[number]['value'];

function Harness({ initial, onChange }: { initial: Mode; onChange: (mode: Mode) => void }) {
  const [mode, setMode] = useState<Mode>(initial);

  return (
    <ToggleButtonGroup
      aria-label="Editor mode"
      value={mode}
      onChange={(next) => {
        setMode(next);
        onChange(next);
      }}
      options={MODES}
    />
  );
}

afterEach(cleanup);

const checked = () => screen.getAllByRole('radio').filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent);

describe('ToggleButtonGroup', () => {
  it('is a radiogroup named by aria-label whose radios are named by the option labels, with exactly the current one checked', () => {
    render(<Harness initial="live" onChange={() => {}} />);

    expect(screen.getByRole('radiogroup', { name: 'Editor mode' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual(['Reading', 'Live edit', 'Source']);
    expect(checked()).toEqual(['Live edit']);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });

  it('reports the option value on a click and moves the check', async () => {
    const onChange = vi.fn();
    render(<Harness initial="reading" onChange={onChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Source' }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('source');
    expect(checked()).toEqual(['Source']);
  });

  it('keeps the current option on and reports nothing when it is clicked again', async () => {
    const onChange = vi.fn();
    render(<Harness initial="live" onChange={onChange} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Live edit' }));

    expect(onChange).not.toHaveBeenCalled();
    expect(checked()).toEqual(['Live edit']);
  });

  it('shows an option title as a tooltip when the option is focused with the keyboard', async () => {
    render(<Harness initial="reading" onChange={() => {}} />);

    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Reading' }));

    expect((await screen.findByRole('tooltip')).textContent).toBe('Read the page');
  });

  it('moves focus with the arrow keys, and Space chooses the focused option', async () => {
    const onChange = vi.fn();
    render(<Harness initial="reading" onChange={onChange} />);

    screen.getByRole('radio', { name: 'Reading' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Live edit' }));
    await userEvent.keyboard(' ');

    expect(onChange).toHaveBeenCalledExactlyOnceWith('live');
    expect(checked()).toEqual(['Live edit']);
  });

  // The role is radiogroup, whose keyboard contract is that an arrow key chooses what it moves to.
  it('chooses the option an arrow key moves to', async () => {
    const onChange = vi.fn();
    render(<Harness initial="reading" onChange={onChange} />);

    screen.getByRole('radio', { name: 'Reading' }).focus();
    await userEvent.keyboard('{ArrowRight}');

    expect(onChange).toHaveBeenLastCalledWith('live');
    expect(checked()).toEqual(['Live edit']);
  });
});
