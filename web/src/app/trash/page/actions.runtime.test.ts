// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import i18next from 'i18next';
import { deferredResponse, jsonResponse } from '../../fk/network.steps';
import { folder, makeTrashItemFixture, makeTrashListFixture, plan, restricted, restoreResult, startTrashPage } from './acceptance.steps';

const handles: ReturnType<typeof startTrashPage>[] = [];

type Toast = Parameters<Parameters<ReturnType<typeof startTrashPage>['observeToasts']>[0]>[0];

const mount = (isAdmin = false) => {
  const handle = startTrashPage({ isAdmin });
  handles.push(handle);

  return handle;
};

beforeEach(async () => {
  await i18next.changeLanguage('en');
});

afterEach(() => {
  for (const handle of handles.splice(0)) handle.dispose();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test.each([
  ['normal', plan, restoreResult, 'Restored: notes/plan.md', '/s/eng/p/restored-page'],
  [
    'conflict',
    plan,
    { ...restoreResult, renamed: true, restoredPath: 'notes/plan-restored.md' },
    'The path was taken — restored alongside as: notes/plan-restored.md',
    '/s/eng/p/restored-page',
  ],
  ['restricted', restricted, { ...restoreResult, restoredPath: 'private/secret.md' }, 'Restored. The page stays restricted to the same people.', null],
  [
    'space',
    makeTrashItemFixture({ kind: 'space', title: 'Workspace', origPath: '', pageId: 'eng' }),
    { ...restoreResult, pageId: 'eng' },
    'Space restored: eng',
    '/s/eng',
  ],
] as const)('TR-12/14/15/16 %s restore emits the real toast, link and invalidation', async (_name, item, result, text, href) => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(makeTrashListFixture({ items: [item], total: 1 })))
    .mockResolvedValueOnce(jsonResponse({ ...result, future: true }))
    .mockResolvedValueOnce(jsonResponse(makeTrashListFixture({ items: [], total: 0 })));

  vi.stubGlobal('fetch', fetch);
  const handle = mount();
  const toasts: Toast[] = [];
  const invalidated: unknown[] = [];
  handle.observeToasts((value) => toasts.push(value));
  handle.observeInvalidations((value) => invalidated.push(value));
  fireEvent.click(await screen.findByRole('button', { name: 'Restore' }));
  await screen.findByTestId('empty-state');
  await vi.waitFor(() => {
    expect(toasts).toEqual([{ text, tone: 'info', href, label: href === null ? null : 'Open' }]);
  });
  expect(invalidated).toEqual([{ space: 'eng', spaces: true }]);
  expect(fetch.mock.calls[1]).toEqual([`/api/trash/${encodeURIComponent(item.id)}/restore`, expect.objectContaining({ method: 'POST' })]);
});

test('TR-13 restore encodes its id and does not submit twice while busy', async () => {
  const item = makeTrashItemFixture({ id: 'id /?#%' });
  const held = deferredResponse();

  const fetch = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(makeTrashListFixture({ items: [item, folder] })))
    .mockReturnValueOnce(held.response)
    .mockResolvedValueOnce(jsonResponse(makeTrashListFixture({ items: [folder], total: 1 })));

  vi.stubGlobal('fetch', fetch);
  mount();
  const buttons = await screen.findAllByRole('button', { name: 'Restore' });
  fireEvent.click(buttons[0]);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  expect(buttons.every((button) => button.hasAttribute('disabled'))).toBe(true);
  fireEvent.click(buttons[0]);
  fireEvent.click(buttons[1]);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe('/api/trash/id%20%2F%3F%23%25/restore');
  held.release(jsonResponse(restoreResult));
  await screen.findByText('Documentation');
});

test.each([null, { ...restoreResult, pageId: 7 }, { ...restoreResult, renamed: 'yes' }, { ...restoreResult, restoredPath: undefined }])(
  'TR-05 rejects malformed restore result %j and keeps the item recoverable',
  async (body) => {
    const fetch = vi.fn().mockResolvedValueOnce(jsonResponse(makeTrashListFixture())).mockResolvedValueOnce(jsonResponse(body));
    vi.stubGlobal('fetch', fetch);
    const handle = mount();
    const toasts: Toast[] = [];
    handle.observeToasts((value) => toasts.push(value));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Restore' }))[0]);
    await vi.waitFor(() => {
      expect(toasts).toEqual([{ text: 'Failed to restore.', tone: 'error', href: null, label: null }]);
    });
    expect(screen.getByText('Work plan').textContent).toBe('Work plan');
    expect(fetch).toHaveBeenCalledTimes(2);
  },
);

test('TR-13 a refused restore shows the localized error and permits retry', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(makeTrashListFixture()))
      .mockResolvedValueOnce(jsonResponse({ error: 'deliberate refusal' }, 403)),
  );
  const handle = mount();
  const toasts: Toast[] = [];
  handle.observeToasts((value) => toasts.push(value));
  fireEvent.click((await screen.findAllByRole('button', { name: 'Restore' }))[0]);
  await vi.waitFor(() => {
    expect(toasts[0]?.text).toBe("You don't have permission to do that.");
  });
  expect(screen.getAllByRole('button', { name: 'Restore' })[0].hasAttribute('disabled')).toBe(false);
});

test('TR-04 an older restore result refreshes the current filter without replacing its rows or URL state', async () => {
  const held = deferredResponse();
  const folders = makeTrashListFixture({ items: [folder], total: 1 });

  const fetch = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(makeTrashListFixture()))
    .mockReturnValueOnce(held.response)
    .mockResolvedValueOnce(jsonResponse(folders))
    .mockResolvedValueOnce(jsonResponse(folders));

  vi.stubGlobal('fetch', fetch);
  mount();
  fireEvent.click((await screen.findAllByRole('button', { name: 'Restore' }))[0]);
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'folder' } });
  await vi.waitFor(() => {
    expect(screen.queryByText('Work plan')).toBeNull();
  });
  held.release(jsonResponse(restoreResult));
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  expect(fetch.mock.calls[3][0]).toBe('/api/trash?kind=folder&limit=100&offset=0');
  expect(screen.getByLabelText('Type')).toHaveProperty('value', 'folder');
  expect(screen.queryByText('Work plan')).toBeNull();
});

test('TR-20 a fetched retention value does not overwrite an edited draft', async () => {
  vi.useFakeTimers();
  const held = deferredResponse();

  const fetch = vi.fn((input: RequestInfo | URL) =>
    String(input) === '/api/trash/settings' ? held.response : Promise.resolve(jsonResponse(makeTrashListFixture())),
  );

  vi.stubGlobal('fetch', fetch);
  mount(true);
  await vi.waitFor(() => {
    expect(screen.getByText('Work plan').textContent).toBe('Work plan');
  });
  const input = screen.getByLabelText('Keep deleted items (days)');
  fireEvent.input(input, { target: { value: '90' } });
  await vi.waitFor(() => {
    expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(false);
  });
  held.release(jsonResponse({ retentionDays: 30 }));
  await vi.advanceTimersByTimeAsync(1000);
  expect(input).toHaveProperty('value', '90');
  expect(screen.getByRole('button', { name: 'Save' }).hasAttribute('disabled')).toBe(false);
});

test.each([null, { retentionDays: '30' }, { wrong: 30 }])('TR-05 rejects malformed settings %j', async (body) => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => Promise.resolve(jsonResponse(String(input) === '/api/trash/settings' ? body : makeTrashListFixture()))),
  );
  mount(true);
  await vi.waitFor(() => {
    expect(screen.getByText('Work plan').textContent).toBe('Work plan');
  });
  await vi.advanceTimersByTimeAsync(1000);
  expect(screen.getByLabelText('Keep deleted items (days)')).toHaveProperty('value', '');
});

test('TR-20 a retention write uses PUT and a nullable integer body', async () => {
  const fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
    Promise.resolve(
      jsonResponse(String(input) === '/api/trash/settings' ? { retentionDays: init?.method === 'PUT' ? null : 30, future: true } : makeTrashListFixture()),
    ),
  );

  vi.stubGlobal('fetch', fetch);
  const handle = mount(true);
  const toasts: Toast[] = [];
  handle.observeToasts((value) => toasts.push(value));
  const input = await screen.findByLabelText('Keep deleted items (days)');
  await vi.waitFor(() => {
    expect(input).toHaveProperty('value', '30');
  });
  fireEvent.input(input, { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await vi.waitFor(() => {
    expect(toasts[0]?.text).toBe('Setting saved.');
  });
  expect(fetch).toHaveBeenCalledWith('/api/trash/settings', expect.objectContaining({ method: 'PUT', body: '{"retentionDays":null}' }));
  expect(input).toHaveProperty('value', '');
});

test('TR-04/20 a stale settings read cannot replace a newer successful save', async () => {
  vi.useFakeTimers();
  const held = deferredResponse();
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === '/api/trash/settings'
        ? init?.method === 'PUT'
          ? Promise.resolve(jsonResponse({ retentionDays: 45 }))
          : held.response
        : Promise.resolve(jsonResponse(makeTrashListFixture())),
    ),
  );
  const handle = mount(true);
  const toasts: Toast[] = [];
  handle.observeToasts((value) => toasts.push(value));
  await vi.waitFor(() => {
    expect(screen.getByText('Work plan').textContent).toBe('Work plan');
  });
  const input = screen.getByLabelText('Keep deleted items (days)');
  fireEvent.input(input, { target: { value: '45' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await vi.waitFor(() => {
    expect(toasts[0]?.text).toBe('Setting saved.');
  });
  held.release(jsonResponse({ retentionDays: 1 }));
  await vi.advanceTimersByTimeAsync(1000);
  expect(input).toHaveProperty('value', '45');
});

test('TR-20 malformed retention write results do not report success or discard the draft', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) =>
      Promise.resolve(
        jsonResponse(
          String(input) === '/api/trash/settings' ? (init?.method === 'PUT' ? { retentionDays: '45' } : { retentionDays: 30 }) : makeTrashListFixture(),
        ),
      ),
    ),
  );
  const handle = mount(true);
  const toasts: Toast[] = [];
  handle.observeToasts((value) => toasts.push(value));
  const input = await screen.findByLabelText('Keep deleted items (days)');
  await vi.waitFor(() => {
    expect(input).toHaveProperty('value', '30');
  });
  fireEvent.input(input, { target: { value: '45' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await vi.waitFor(() => {
    expect(toasts[0]?.text).toBe('Failed to save the setting.');
  });
  expect(input).toHaveProperty('value', '45');
  expect(toasts[0]?.tone).toBe('error');
});
