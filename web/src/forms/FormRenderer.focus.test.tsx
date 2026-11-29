// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { FormRenderer } from './FormRenderer';

beforeEach(async () => {
  await i18next.changeLanguage('en');
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => { cleanup(); vi.clearAllTimers(); vi.useRealTimers(); });

function mountRequiredForm() {
  return render(<FormRenderer title="Feedback" fields={[
    { columnId: 'answer', label: 'Answer', kind: 'text', required: true },
  ]} onSubmit={async () => ({ ok: true })} />);
}

it('cancels required-field focus when the form unmounts before the next frame', () => {
  const form = mountRequiredForm();
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(vi.getTimerCount()).toBe(1);
  form.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps only the latest required-field focus frame after repeated submissions', () => {
  mountRequiredForm();
  const submit = screen.getByRole('button', { name: 'Submit' });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(vi.getTimerCount()).toBe(1);
});
