// @vitest-environment jsdom
/** The kit Checkbox (HeroUI): what a person sees, hears and can do with it, and the boolean the caller gets back. */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Checkbox, type CheckboxProps } from './Checkbox';

function Harness({ initial = false, onChange, ...rest }: { initial?: boolean; onChange?: (checked: boolean) => void } & Partial<CheckboxProps>) {
  const [checked, setChecked] = useState(initial);

  return (
    <Checkbox
      label="Include child pages"
      {...(rest as object)}
      checked={checked}
      onChange={(next) => {
        setChecked(next);
        onChange?.(next);
      }}
    />
  );
}

afterEach(cleanup);

const box = (name = 'Include child pages') => screen.getByRole<HTMLInputElement>('checkbox', { name });

const describedBy = (el: HTMLElement) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');

describe('Checkbox', () => {
  it('is named by its label, and the hint is its description, not part of its name', () => {
    render(<Harness hint="Every page below this one is exported too" />);

    expect(box().checked).toBe(false);
    expect(describedBy(box())).toContain('Every page below this one is exported too');
  });

  it.each([[false, true], [true, false]])('reports a boolean, never an event, when a checkbox that is %s is clicked', async (initial, expected) => {
    const onChange = vi.fn();
    render(<Harness initial={initial} onChange={onChange} />);

    await userEvent.click(box());

    expect(onChange).toHaveBeenCalledExactlyOnceWith(expected);
    expect(box().checked).toBe(expected);
  });

  it('toggles when its label text is clicked, but not when its hint text is clicked', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} hint="Every page below this one is exported too" />);

    await userEvent.click(screen.getByText('Every page below this one is exported too'));
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByText('Include child pages'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('toggles with Space when focused', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);

    await userEvent.tab();
    expect(document.activeElement).toBe(box());
    await userEvent.keyboard(' ');

    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('shows the dash of "some selected", is not checked, and a click reports true', async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Select all rows" checked={false} indeterminate onChange={onChange} />);

    expect(box('Select all rows').indeterminate || box('Select all rows').getAttribute('aria-checked') === 'mixed').toBe(true);
    expect(box('Select all rows').checked).toBe(false);

    await userEvent.click(box('Select all rows'));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('with a hidden label shows no text but is still named by the label', () => {
    render(<Checkbox label="Done" hideLabel checked={false} onChange={() => {}} />);

    expect(box('Done')).toBeTruthy();
    expect(screen.queryByText('Done')).toBeNull();
  });

  it('does nothing when disabled: not focusable by Tab, no change by click or Space', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} disabled />);

    expect(box().disabled).toBe(true);
    await userEvent.click(box());
    await userEvent.tab();
    await userEvent.keyboard(' ');

    expect(onChange).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(box());
  });

  it('takes focus on mount when asked to', () => {
    render(<Harness autoFocus />);

    expect(document.activeElement).toBe(box());
  });
});
