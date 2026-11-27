// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18next from 'i18next';
import { FormRenderer } from './FormRenderer';

beforeEach(async () => {
  await i18next.changeLanguage('en');
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => { cleanup(); vi.clearAllTimers(); vi.useRealTimers(); });

it.each(['answer', 'answer"\\[part]'])('focuses a required field named %s when its frame runs', columnId => {
  render(<FormRenderer title="Feedback" fields={[
    { columnId, label: 'Answer', kind: 'text', required: true },
  ]} onSubmit={async () => ({ ok: true })} />);
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  act(() => vi.advanceTimersByTime(20));
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /Answer/ }));
});
