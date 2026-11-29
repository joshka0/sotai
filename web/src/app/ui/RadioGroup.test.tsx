// @vitest-environment jsdom
/**
 * The kit RadioGroup (HeroUI) replaced native radios on a dozen screens. These tests pin what a person using a
 * keyboard, a pointer or a screen reader gets, and the exact value each change reports to the caller.
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RadioGroup } from './RadioGroup';

const PLANS = [
  { value: 'import', label: 'Import a vault' },
  { value: 'empty', label: 'Start empty' },
  { value: 'template', label: 'Use a template' },
] as const;

type Plan = (typeof PLANS)[number]['value'];

/** Keeps the chosen value like a screen does, and reports each change to `onChange`. */
function Harness({ initial = '', onChange, ...rest }: { initial?: Plan | ''; onChange?: (value: Plan) => void; disabled?: boolean }) {
  const [value, setValue] = useState<Plan | ''>(initial);

  return (
    <RadioGroup
      label="Where do you start?"
      options={PLANS}
      {...rest}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

afterEach(cleanup);

const radio = (name: string) => screen.getByRole('radio', { name });

const checkedNames = () => screen.getAllByRole<HTMLInputElement>('radio').filter((r) => r.checked).map((r) => r.closest('label')?.textContent);

describe('RadioGroup', () => {
  it('is a radiogroup named by its label, with one radio per option named by the option label', () => {
    render(<Harness />);

    expect(screen.getByRole('radiogroup', { name: 'Where do you start?' })).toBeTruthy();
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['Import a vault', 'Start empty', 'Use a template']);
  });

  it('is named by aria-label when the surrounding UI already names it', () => {
    render(<RadioGroup aria-label="Export scope" value="" onChange={() => {}} options={PLANS} />);

    expect(screen.getByRole('radiogroup', { name: 'Export scope' })).toBeTruthy();
  });

  it.each([['an empty string', ''], ['null', null]])('checks nothing when the value is %s, and Tab enters the group on the first radio where Space chooses it', async (_name, value) => {
    const onChange = vi.fn();
    render(<RadioGroup label="Where do you start?" value={value} onChange={onChange} options={PLANS} />);

    expect(screen.getAllByRole<HTMLInputElement>('radio').some((r) => r.checked)).toBe(false);

    await userEvent.tab();
    expect(document.activeElement).toBe(radio('Import a vault'));
    await userEvent.keyboard(' ');
    expect(onChange).toHaveBeenCalledExactlyOnceWith('import');
  });

  it('checks nothing and does not throw when the value matches no option', () => {
    // SAFETY: This negative fixture supplies a value outside Plan to exercise the unmatched-value case.
    render(<RadioGroup label="Where do you start?" value={'zip' as Plan} onChange={() => {}} options={PLANS} />);

    expect(screen.getAllByRole<HTMLInputElement>('radio').some((r) => r.checked)).toBe(false);
  });

  it('checks the radio whose value is chosen, and reports the option value string exactly on a click', async () => {
    const onChange = vi.fn();
    render(<Harness initial="import" onChange={onChange} />);
    expect(checkedNames()).toEqual(['Import a vault']);

    await userEvent.click(radio('Use a template'));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('template');
    expect(checkedNames()).toEqual(['Use a template']);
  });

  it('does not report a change when the already-chosen option is clicked again', async () => {
    const onChange = vi.fn();
    render(<Harness initial="empty" onChange={onChange} />);

    await userEvent.click(radio('Start empty'));

    expect(onChange).not.toHaveBeenCalled();
  });

  it('chooses the option when its label text is clicked, not only the dot', async () => {
    const onChange = vi.fn();
    render(<Harness initial="import" onChange={onChange} />);

    await userEvent.click(screen.getByText('Start empty'));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('empty');
  });

  it('moves focus and the choice with the arrow keys, wraps at both ends, and Tab leaves the group', async () => {
    const onChange = vi.fn();
    render(
      <>
        <Harness initial="import" onChange={onChange} />
        <button type="button">After</button>
      </>,
    );

    await userEvent.tab();
    expect(document.activeElement).toBe(radio('Import a vault'));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(radio('Start empty'));
    expect(checkedNames()).toEqual(['Start empty']);
    await userEvent.keyboard('{ArrowRight}');
    expect(checkedNames()).toEqual(['Use a template']);
    await userEvent.keyboard('{ArrowDown}');
    expect(checkedNames()).toEqual(['Import a vault']);
    await userEvent.keyboard('{ArrowUp}');
    expect(checkedNames()).toEqual(['Use a template']);
    await userEvent.keyboard('{ArrowLeft}');
    expect(checkedNames()).toEqual(['Start empty']);
    expect(onChange.mock.calls.map((c) => c[0])).toEqual(['empty', 'template', 'import', 'template', 'empty']);

    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After' }));
  });

  it('skips a disabled option with the arrow keys and never chooses it by click', async () => {
    const onChange = vi.fn();
    const options = [PLANS[0], { ...PLANS[1], disabled: true }, PLANS[2]];
    render(<RadioGroup label="Where do you start?" value="import" onChange={onChange} options={options} />);

    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith('template');

    onChange.mockClear();
    await userEvent.click(radio('Start empty'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is operable by no one when the whole group is disabled', async () => {
    const onChange = vi.fn();
    render(<Harness initial="import" onChange={onChange} disabled />);

    for (const r of screen.getAllByRole<HTMLInputElement>('radio')) expect(r.disabled).toBe(true);
    await userEvent.click(radio('Start empty'));
    await userEvent.tab();
    await userEvent.keyboard('{ArrowDown}');

    expect(onChange).not.toHaveBeenCalled();
    expect(checkedNames()).toEqual(['Import a vault']);
  });

  it('puts all radios of one group under one name, and two groups on a page under two', () => {
    render(
      <>
        <RadioGroup aria-label="First" value="" onChange={() => {}} options={PLANS} />
        <RadioGroup aria-label="Second" value="" onChange={() => {}} options={PLANS} />
      </>,
    );

    const names = (group: string) => new Set(Array.from(screen.getByRole('radiogroup', { name: group }).querySelectorAll<HTMLInputElement>('input[type="radio"]')).map((r) => r.name));
    expect(names('First').size).toBe(1);
    expect(names('Second').size).toBe(1);
    expect([...names('First')][0]).not.toBe([...names('Second')][0]);
  });

  it('flags the group as invalid and points at its help text', () => {
    render(
      <>
        <RadioGroup label="Where do you start?" value="" onChange={() => {}} options={PLANS} invalid describedBy="plan-help" />
        <p id="plan-help">Pick one.</p>
      </>,
    );

    const group = screen.getByRole('radiogroup', { name: 'Where do you start?' });
    expect(group.getAttribute('aria-invalid')).toBe('true');
    expect(group.getAttribute('aria-describedby')).toContain('plan-help');
  });

  it('reads an option hint as that radio\'s description, not part of its name', () => {
    const options = [{ value: 'import', label: 'Import a vault', hint: 'Markdown files from a folder' }, PLANS[1]];
    render(<RadioGroup label="Where do you start?" value="" onChange={() => {}} options={options} />);

    const r = radio('Import a vault');
    const description = (r.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join(' ');
    expect(description).toContain('Markdown files from a folder');
  });

  it('chooses the option when the padded area of a card is clicked', async () => {
    const onChange = vi.fn();
    render(<RadioGroup label="Where do you start?" value="" onChange={onChange} options={PLANS} variant="card" />);

    // The card is the <label> that wraps the input: a click on it, not on the dot or the text, chooses.
    await userEvent.click(radio('Use a template').closest('label')!);

    expect(onChange).toHaveBeenCalledExactlyOnceWith('template');
  });

  // Checked by the type check (`npm run typecheck`), not by running: a control with no name must not compile.
  it('requires a name: a RadioGroup with neither label nor aria-label does not type-check', () => {
    // @ts-expect-error no label, aria-label or aria-labelledby
    const unnamed = <RadioGroup value="" onChange={() => {}} options={PLANS} />;
    expect(unnamed).toBeTruthy();
  });
});
