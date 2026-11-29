// @vitest-environment jsdom
/**
 * The kit NumberField (HeroUI) replaced `<input type="number">`. Pins what is committed to the caller and when:
 * a person types freely, and the value is rounded, clamped and handed over only when the entry is done.
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from 'react-aria';
import { NumberField, type NumberFieldProps } from './NumberField';

type Rest = Partial<Omit<NumberFieldProps, 'value' | 'onChange'>>;

/** Holds the committed value like a screen does; `onChange` sees every commit. */
function Harness({ initial = null, onChange, ...rest }: { initial?: number | null; onChange?: (value: number | null) => void } & Rest) {
  const [value, setValue] = useState<number | null>(initial);

  return (
    <>
      <NumberField
        aria-label="Keep deleted pages (days)"
        {...(rest as object)}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      <button type="button">Elsewhere</button>
    </>
  );
}

afterEach(cleanup);

const field = () => screen.getByRole('textbox', { name: 'Keep deleted pages (days)' }) as HTMLInputElement;

/** Replaces what is in the field with `text`, as a person does: select all, type. */
async function typeInto(text: string) {
  await userEvent.clear(field());

  if (text !== '') await userEvent.type(field(), text);
}

describe('NumberField', () => {
  it('is a named text input with a "Number field" role description, not a spinbutton', () => {
    render(<Harness initial={30} />);

    expect(field().value).toBe('30');
    expect(field().getAttribute('aria-roledescription')).toBe('Number field');
    expect(screen.queryByRole('spinbutton')).toBeNull();
  });

  it('is named by a visible label when one is given', () => {
    render(<NumberField label="Lifetime (days)" value={7} onChange={() => {}} />);

    expect(screen.getByRole('textbox', { name: 'Lifetime (days)' })).toBeTruthy();
  });

  it('commits the typed number on Enter and on leaving the field, never on a keystroke', async () => {
    const onChange = vi.fn();
    render(<Harness initial={30} onChange={onChange} />);

    await typeInto('45');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledExactlyOnceWith(45);

    onChange.mockClear();
    await typeInto('60');
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(60);
  });

  it('commits null for an emptied field, and for a lone minus or point, never NaN', async () => {
    const onChange = vi.fn();
    render(<Harness initial={30} onChange={onChange} />);

    await typeInto('');
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(null);

    for (const lone of ['-', '.']) {
      onChange.mockClear();
      await typeInto(lone);
      await userEvent.keyboard('{Enter}');

      for (const call of onChange.mock.calls) expect(call[0]).toBeNull();
    }
  });

  it('moves a value outside min..max to the nearest bound when it is committed', async () => {
    const onChange = vi.fn();
    render(<Harness initial={30} onChange={onChange} min={1} max={3650} integer />);

    await typeInto('0');
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(1);

    await typeInto('5000');
    await userEvent.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith(3650);
    expect(field().value).toBe('3650');
  });

  it('rounds a typed fraction to a whole number when the field is integer, and shows 2026 without a thousands separator', async () => {
    const onChange = vi.fn();
    render(<Harness initial={2026} onChange={onChange} integer />);
    expect(field().value).toBe('2026');

    await typeInto('2.7');
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenLastCalledWith(3);
  });

  it('rounds a pasted fraction to a whole number when the field is integer', async () => {
    const onChange = vi.fn();
    render(<Harness initial={5} onChange={onChange} integer />);

    await userEvent.clear(field());
    await userEvent.paste('2.7');
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenLastCalledWith(3);
  });

  it('keeps a decimal whole, to 20 places, when the field is not integer', async () => {
    const onChange = vi.fn();
    render(<Harness initial={null} onChange={onChange} />);

    await typeInto('1.23456789');
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenLastCalledWith(1.23456789);
    expect(field().value).toBe('1.23456789');
  });

  it('accepts a negative number', async () => {
    const onChange = vi.fn();
    render(<Harness initial={0} onChange={onChange} />);

    await typeInto('-12');
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenLastCalledWith(-12);
  });

  it('steps by 1 with the arrow keys and the step buttons, and stops at the bounds', async () => {
    const onChange = vi.fn();
    render(<Harness initial={5} onChange={onChange} integer min={4} max={6} />);

    field().focus();
    await userEvent.keyboard('{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith(6);
    await userEvent.keyboard('{ArrowUp}');
    expect(field().value).toBe('6');

    await userEvent.click(screen.getByRole('button', { name: /^Decrease/ }));
    expect(field().value).toBe('5');
    await userEvent.click(screen.getByRole('button', { name: /^Decrease/ }));
    await userEvent.click(screen.getByRole('button', { name: /^Decrease/ }));
    expect(field().value).toBe('4');
    await userEvent.click(screen.getByRole('button', { name: /^Increase/ }));
    expect(field().value).toBe('5');
  });

  it('shows the placeholder while empty', () => {
    render(<NumberField aria-label="Retention" value={null} onChange={() => {}} placeholder="∞" />);

    expect(screen.getByRole('textbox', { name: 'Retention' }).getAttribute('placeholder')).toBe('∞');
  });

  it('is not editable when disabled', async () => {
    const onChange = vi.fn();
    render(<Harness initial={30} onChange={onChange} disabled />);

    expect(field().disabled).toBe(true);
    await userEvent.type(field(), '5{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('flags a required field and an invalid one, and points at its help text', () => {
    render(
      <>
        <NumberField aria-label="Retention" value={null} onChange={() => {}} required invalid describedBy="help" />
        <p id="help">Between 1 and 3650.</p>
      </>,
    );

    const input = screen.getByRole('textbox', { name: 'Retention' });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.hasAttribute('required') || input.getAttribute('aria-required') === 'true').toBe(true);
    expect((input.getAttribute('aria-describedby') ?? '') + (screen.getByRole('group').getAttribute('aria-describedby') ?? '')).toContain('help');
  });

  it('takes focus on mount when asked to', () => {
    render(<Harness initial={7} autoFocus />);

    expect(document.activeElement).toBe(field());
  });

  it('reads a comma as the decimal mark in a German locale, and shows the stored number with one', async () => {
    const onChange = vi.fn();
    render(
      <I18nProvider locale="de-DE">
        <Harness initial={2.5} onChange={onChange} />
      </I18nProvider>,
    );
    expect(field().value).toBe('2,5');

    await typeInto('1,5');
    await userEvent.keyboard('{Enter}');

    expect(onChange).toHaveBeenLastCalledWith(1.5);
  });

  // Checked by the type check (`npm run typecheck`), not by running: a control with no name must not compile.
  it('requires a name: a NumberField with neither label nor aria-label does not type-check', () => {
    // @ts-expect-error no label, aria-label or aria-labelledby
    const unnamed = <NumberField value={null} onChange={() => {}} />;
    expect(unnamed).toBeTruthy();
  });
});
