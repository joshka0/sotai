// @vitest-environment jsdom
/**
 * The form's number, date, long-text and checkbox fields are kit controls (HeroUI). What a form sends on submit
 * must not change with them: a number is still the TEXT typed ("42", ""), a date is YYYY-MM-DD, a checkbox a boolean.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18next from 'i18next';
import type { FormField } from '@shared/contracts';
import { FormRenderer } from './FormRenderer';

beforeAll(async () => {
  await i18next.changeLanguage('en');
});

afterEach(cleanup);

function renderForm(fields: FormField[]) {
  const onSubmit = vi.fn(async (_values: Record<string, unknown>) => ({ ok: true }));
  render(<FormRenderer title="Registration" fields={fields} onSubmit={onSubmit} />);

  return onSubmit;
}

const submit = () => userEvent.click(screen.getByRole('button', { name: 'Submit' }));

describe('FormRenderer number field', () => {
  const AGE: FormField = { columnId: 'age', label: 'Age', required: false, kind: 'number' };

  it('sends the answer as the typed text', async () => {
    const onSubmit = renderForm([AGE]);

    await userEvent.type(screen.getByRole('textbox', { name: 'Age' }), '42');
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].age).toBe('42');
  });

  it('sends the text of a decimal as typed', async () => {
    const onSubmit = renderForm([AGE]);

    await userEvent.type(screen.getByRole('textbox', { name: 'Age' }), '3.5');
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].age).toBe('3.5');
  });

  it('blocks submit for an empty required number, shows an error and focuses the field', async () => {
    const onSubmit = renderForm([{ ...AGE, required: true }]);

    await submit();

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Age' })));
  });

  it('submits once when Enter is pressed in the field', async () => {
    const onSubmit = renderForm([{ ...AGE, required: true }]);

    await userEvent.type(screen.getByRole('textbox', { name: 'Age' }), '42{Enter}');

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].age).toBe('42');
  });
});

describe('FormRenderer date field', () => {
  const DEADLINE: FormField = { columnId: 'deadline', label: 'Deadline', required: false, kind: 'date' };

  it('sends the answer as YYYY-MM-DD', async () => {
    const onSubmit = renderForm([DEADLINE]);

    await userEvent.click(screen.getByRole('spinbutton', { name: /^month, Deadline/ }));
    // Segments are typed in the locale's order; the test locale is en-US (month, day, year).
    await userEvent.keyboard('03052026');
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].deadline).toBe('2026-03-05');
  });

  it('blocks submit for an empty required date', async () => {
    const onSubmit = renderForm([{ ...DEADLINE, required: true }]);

    await submit();

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('FormRenderer long text field', () => {
  const STORY: FormField = { columnId: 'story', label: 'Your story', required: true, kind: 'longtext' };

  it('blocks submit for an empty required text and describes the field by its error', async () => {
    const onSubmit = renderForm([STORY]);

    await submit();

    const alert = await screen.findByRole('alert');
    expect(onSubmit).not.toHaveBeenCalled();
    const box = screen.getByRole('textbox', { name: /Your story/ });
    expect(box.getAttribute('aria-describedby') ?? '').toContain(alert.id);
  });

  it('sends several lines as typed', async () => {
    const onSubmit = renderForm([STORY]);

    await userEvent.type(screen.getByRole('textbox', { name: /Your story/ }), 'First{Enter}Second');
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].story).toBe('First\nSecond');
  });
});

describe('FormRenderer checkbox field', () => {
  it('sends a ticked box as true', async () => {
    const onSubmit = renderForm([{ columnId: 'news', label: 'Newsletter', required: false, kind: 'checkbox' }]);

    await userEvent.click(screen.getByRole('checkbox', { name: /Newsletter/ }));
    await submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].news).toBe(true);
  });
});
