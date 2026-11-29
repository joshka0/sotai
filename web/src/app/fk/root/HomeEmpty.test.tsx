// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { HomeEmpty } from './HomeEmpty';

vi.mock('../../onboarding/Onboarding', () => ({ Onboarding: () => <p>welcome wizard</p> }));

vi.mock('../../onboarding/NoSpace', () => ({ NoSpace: () => <p>no space yet</p> }));

afterEach(cleanup);

const renderWith = (data: unknown) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  if (data !== undefined) client.setQueryData(['spaces'], data);
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const view = render(<QueryClientProvider client={client}><HomeEmpty /></QueryClientProvider>);
  vi.unstubAllGlobals();

  return { view, fetch };
};

test('SC-34 an empty list on the first run shows onboarding', () => {
  renderWith({ spaces: [], firstRun: true });
  expect(screen.getByText('welcome wizard')).toBeTruthy();
  expect(screen.queryByText('no space yet')).toBeNull();
});

test('SC-34 an empty list after the first run shows the no space screen', () => {
  renderWith({ spaces: [], firstRun: false });
  expect(screen.getByText('no space yet')).toBeTruthy();
  expect(screen.queryByText('welcome wizard')).toBeNull();
});

test('SC-34 and SC-36 a list that holds a space shows neither, and the island makes no request of its own', () => {
  const { view, fetch } = renderWith({ spaces: [{ slug: 'eng', name: 'Eng' }], firstRun: false });
  expect(view.container.textContent).toBe('');
  expect(fetch).not.toHaveBeenCalled();
});

test('SC-32 and SC-36 with no list in the cache it shows nothing and makes no request', () => {
  const { view, fetch } = renderWith(undefined);
  expect(view.container.textContent).toBe('');
  expect(fetch).not.toHaveBeenCalled();
});
