// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { screen } from '@testing-library/react';
import i18next from 'i18next';
import { jsonResponse } from '../../fk/network.steps';
import { EmptyTrash, PurgeItem } from './command';
import { makeTrashListFixture, startTrashMutation } from './acceptance.steps';

const handles: ReturnType<typeof startTrashMutation>[] = [];

type Toast = Parameters<Parameters<ReturnType<typeof startTrashMutation>['observeToasts']>[0]>[0];

beforeEach(async () => { await i18next.changeLanguage('en'); });

afterEach(() => { for (const handle of handles.splice(0)) handle.dispose(); vi.unstubAllGlobals(); });

const actions = [
  { name: 'purge', command: PurgeItem({ id: 'id /?#%', locale: 'en' }), url: '/api/trash/id%20%2F%3F%23%25', valid: { ok: true }, invalid: { ok: false } },
  { name: 'empty', command: EmptyTrash({ space: 'eng /&', locale: 'en' }), url: '/api/trash?space=eng%20%2F%26', valid: { removed: 7 }, invalid: { removed: '7' } },
] as const;

test.each(actions)('TR-05/19 $name uses its encoded DELETE endpoint and refreshes only after decoded success', async action => {
  const fetch = vi.fn().mockResolvedValueOnce(jsonResponse({ ...action.valid, future: true }))
    .mockResolvedValueOnce(jsonResponse(makeTrashListFixture({ items: [], total: 0 })));

  vi.stubGlobal('fetch', fetch); const handle = startTrashMutation(action.command); handles.push(handle);
  const invalidations: unknown[] = []; const toasts: Toast[] = [];
  handle.observeInvalidations(value => invalidations.push(value)); handle.observeToasts(value => toasts.push(value));
  await screen.findByTestId('empty-state');
  expect(fetch.mock.calls[0]).toEqual([action.url, expect.objectContaining({ method: 'DELETE' })]);
  expect(fetch).toHaveBeenCalledTimes(2); expect(invalidations).toEqual([{ space: null, spaces: false }]);

  if (action.name === 'empty') expect(toasts).toEqual([{ text: 'Trash emptied: 7', tone: 'info', href: null, label: null }]);
});

test.each(actions)('TR-05 malformed $name responses cannot masquerade as successful writes', async action => {
  const fetch = vi.fn().mockResolvedValueOnce(jsonResponse(action.invalid));
  vi.stubGlobal('fetch', fetch); const handle = startTrashMutation(action.command); handles.push(handle);
  const toasts: Toast[] = []; handle.observeToasts(value => toasts.push(value));
  await vi.waitFor(() => { expect(toasts).toEqual([{ text: 'Failed to delete.', tone: 'error', href: null, label: null }]); });
  expect(fetch).toHaveBeenCalledTimes(1); expect(screen.getByText('Work plan').textContent).toBe('Work plan');
});

test.each(actions)('TR-19 $name HTTP refusal reports the localized failure without refreshing away recoverable rows', async action => {
  const fetch = vi.fn().mockResolvedValueOnce(jsonResponse({ error: 'deliberate refusal' }, 403));
  vi.stubGlobal('fetch', fetch); const handle = startTrashMutation(action.command); handles.push(handle);
  const toasts: Toast[] = []; handle.observeToasts(value => toasts.push(value));
  await vi.waitFor(() => { expect(toasts[0]?.text).toBe("You don't have permission to do that."); });
  expect(fetch).toHaveBeenCalledTimes(1); expect(screen.getByText('Work plan').textContent).toBe('Work plan');
});
