// @vitest-environment jsdom
/**
 * The kit DatePicker and DateField (HeroUI) replaced `<input type="date">` and `datetime-local`. They keep the same
 * strings in and out (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm`), so stored values and API payloads do not change.
 * Segments are found by their accessible names and read by value, in a fixed day-first locale.
 */
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nProvider } from 'react-aria';
import i18next from 'i18next';
import { DateField, DatePicker, type DateInputProps } from './DatePicker';
import { Locale } from './Locale';
import '../i18n/register';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

type Rest = Partial<Omit<DateInputProps, 'value' | 'onChange' | 'aria-label' | 'label' | 'aria-labelledby'>>;

/** Holds the value like a screen does, in en-GB (day, month, year). */
function Harness({ initial = '', onChange, kind = 'picker', ...rest }: { initial?: string; onChange?: (value: string) => void; kind?: 'picker' | 'field' } & Rest) {
  const [value, setValue] = useState(initial);
  const Control = kind === 'picker' ? DatePicker : DateField;

  return (
    <I18nProvider locale="en-GB">
      <Control
        aria-label="Expires at"
        {...rest}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
    </I18nProvider>
  );
}

const segment = (part: string) => screen.getByRole('spinbutton', { name: new RegExp(`^${part},`) });

const segmentValues = (...parts: string[]) => parts.map((part) => segment(part).getAttribute('aria-valuenow'));

const segmentTexts = () => Array.from(document.querySelectorAll('[data-type]:not([data-type="literal"])')).map((el) => el.getAttribute('data-type'));

/** Types digits into the field from its first segment; the field moves on by itself after each full segment. */
async function typeDigits(digits: string) {
  await userEvent.click(document.querySelector<HTMLElement>('[data-type]:not([data-type="literal"])')!);
  await userEvent.keyboard(digits);
}

describe('DateField', () => {
  it('shows a stored day in its segments, day first in en-GB', () => {
    render(<Harness kind="field" initial="2026-10-14" />);

    expect(segmentTexts()).toEqual(['day', 'month', 'year']);
    expect(segmentValues('day', 'month', 'year')).toEqual(['14', '10', '2026']);
  });

  it.each([['text that is not a date', 'next tuesday'], ['a date with a time on a day field', '2026-10-14T09:30'], ['an impossible day', '2026-02-31']])('shows an empty field and does not throw for %s', (_name, stored) => {
    render(<Harness kind="field" initial={stored} />);

    expect(segment('day').getAttribute('aria-valuenow')).toBeNull();
    expect(segment('year').getAttribute('aria-valuenow')).toBeNull();
  });

  it('reports a day as YYYY-MM-DD once the last segment is complete', async () => {
    const onChange = vi.fn();
    render(<Harness kind="field" onChange={onChange} />);

    await typeDigits('05032026');

    expect(onChange).toHaveBeenLastCalledWith('2026-03-05');
  });

  it('does not report a half-typed date, and keeps the stored value until a whole date is typed', async () => {
    const onChange = vi.fn();
    render(<Harness kind="field" initial="2026-10-14" onChange={onChange} />);

    await userEvent.click(segment('day'));
    await userEvent.keyboard('{Backspace}'); // 14 becomes 1: still a whole date
    onChange.mockClear();
    await userEvent.keyboard('{Backspace}'); // the day is empty: not a date
    expect(segment('day').getAttribute('aria-valuenow')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard('21');

    expect(onChange).toHaveBeenLastCalledWith('2026-10-21');
  });

  it('reports an empty string when every segment is cleared', async () => {
    const onChange = vi.fn();
    render(<Harness kind="field" initial="2026-10-14" onChange={onChange} />);

    for (const part of ['day', 'month', 'year']) {
      await userEvent.click(segment(part));
      await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}');
    }

    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('reports a minute as YYYY-MM-DDTHH:mm with no seconds and no zone, and a changed day keeps the time, also across a spring-forward date', async () => {
    const onChange = vi.fn();
    render(<Harness kind="field" initial="2026-03-29T03:30" granularity="minute" onChange={onChange} />);
    expect(segmentValues('hour', 'minute')).toEqual(['3', '30']);

    await userEvent.click(segment('day'));
    await userEvent.keyboard('30');

    expect(onChange).toHaveBeenLastCalledWith('2026-03-30T03:30');
  });

  it('opens no pop-up, so focus stays in the field', async () => {
    render(<Harness kind="field" initial="2026-10-14" />);

    await userEvent.click(segment('day'));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('grid')).toBeNull();
    expect(document.activeElement).toBe(segment('day'));
  });

  it('reports focus and blur of the whole field, not of each segment, to its caller', async () => {
    const onBlur = vi.fn();
    render(
      <>
        <Harness kind="field" initial="2026-10-14" onBlur={onBlur} />
        <button type="button">Elsewhere</button>
      </>,
    );

    await userEvent.click(segment('day'));
    await userEvent.tab();
    await userEvent.tab();
    expect(onBlur).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));

    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});

describe('DatePicker', () => {
  const openCalendar = async () => {
    await userEvent.click(screen.getByRole('button', { name: /calendar/i }));

    return screen.findByRole('grid');
  };

  it('picks a day on the calendar and reports it as YYYY-MM-DD', async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-10-14" onChange={onChange} />);

    const grid = await openCalendar();
    await userEvent.click(within(grid).getByRole('button', { name: /20 October 2026/ }));

    expect(onChange).toHaveBeenLastCalledWith('2026-10-20');
  });

  it('keeps the typed time when a day is picked in minute mode', async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-10-14T16:45" granularity="minute" onChange={onChange} />);

    const grid = await openCalendar();
    await userEvent.click(within(grid).getByRole('button', { name: /20 October 2026/ }));

    expect(onChange).toHaveBeenLastCalledWith('2026-10-20T16:45');
  });

  it('moves between months on the calendar', async () => {
    render(<Harness initial="2026-10-14" />);

    await openCalendar();
    await userEvent.click(screen.getAllByRole('button', { name: 'Next' })[0]);

    expect(screen.getByRole('grid').getAttribute('aria-label')).toMatch(/November 2026/);
  });

  it('closes the calendar on Escape and returns focus to the picker', async () => {
    render(<Harness initial="2026-10-14" />);

    await openCalendar();
    await userEvent.keyboard('{Escape}');

    expect(screen.queryByRole('grid')).toBeNull();
    // Focus goes back to the picker's own calendar button, not to the page.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /calendar/i })));
  });

  it('clears an optional date with the Clear button and reports an empty string', async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-10-14" onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(onChange).toHaveBeenCalledExactlyOnceWith('');
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it.each([['required', { required: true }], ['disabled', { disabled: true }]])('has no Clear button when %s', (_name, props) => {
    render(<Harness initial="2026-10-14" {...props} />);

    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('has no Clear button while empty', () => {
    render(<Harness initial="" />);

    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
  });

  it('cannot be opened or edited when disabled', async () => {
    const onChange = vi.fn();
    render(<Harness initial="2026-10-14" disabled onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: /calendar/i }));
    await userEvent.click(segment('day'));
    await userEvent.keyboard('21');

    expect(screen.queryByRole('grid')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Locale', () => {
  // The header row is aria-hidden (the day buttons carry the full names), so it is read from the DOM.
  const weekdayHeaders = () => Array.from(document.querySelectorAll('th')).map((h) => h.textContent);

  it('gives English a day-first date and a week that starts on Monday', async () => {
    await i18next.changeLanguage('en');
    render(
      <Locale>
        <DatePicker aria-label="Expires at" value="2026-10-14" onChange={() => {}} />
      </Locale>,
    );

    expect(segmentTexts()).toEqual(['day', 'month', 'year']);
    await userEvent.click(screen.getByRole('button', { name: /calendar/i }));
    await screen.findByRole('grid');
    expect(weekdayHeaders()[0]).toBe('Mon');
  });

  it('gives Russian a day-first date and a Monday week, and follows a language switch at once', async () => {
    await i18next.changeLanguage('en');
    render(
      <Locale>
        <DatePicker aria-label="Expires at" value="2026-10-14" onChange={() => {}} />
      </Locale>,
    );
    await act(async () => {
      await i18next.changeLanguage('ru');
    });

    expect(segmentTexts()).toEqual(['day', 'month', 'year']);
    await userEvent.click(screen.getByRole('button', { name: /календар|calendar/i }));
    await screen.findByRole('grid');
    expect(weekdayHeaders()[0]).toMatch(/^пн/i);
    await i18next.changeLanguage('en');
  });

  it('throws an error that names the file to edit for a language it has no locale for', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await i18next.changeLanguage('pl');

    try {
      expect(() => render(<Locale><span /></Locale>)).toThrow(/LOCALES in web\/src\/app\/formatDate\.ts/);
    } finally {
      error.mockRestore();
      await i18next.changeLanguage('en');
    }
  });

  // Checked by the type check (`npm run typecheck`), not by running: a control with no name must not compile.
  it('requires a name: a DatePicker with neither label nor aria-label does not type-check', () => {
    // @ts-expect-error no label, aria-label or aria-labelledby
    const unnamed = <DatePicker value="" onChange={() => {}} />;
    expect(unnamed).toBeTruthy();
  });
});
