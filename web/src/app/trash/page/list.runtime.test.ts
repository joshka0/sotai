// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import i18next from 'i18next';
import { UNAUTHORIZED_EVENT, installSession } from '../../fk/session/unauthorized';
import { resetConnectivityForTests } from '../../offline/connectivity';
import { deferredResponse, jsonResponse } from '../../fk/network.steps';
import { makeTrashItemFixture, makeTrashListFixture, startTrashPage } from './acceptance.steps';

const handles: ReturnType<typeof startTrashPage>[] = [];

const mount = (options?: Parameters<typeof startTrashPage>[0]) => {
  const handle = startTrashPage(options);
  handles.push(handle);

  return handle;
};

beforeEach(async () => {
  await i18next.changeLanguage('en');
  resetConnectivityForTests();
});

afterEach(() => {
  for (const handle of handles.splice(0)) handle.dispose();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  resetConnectivityForTests();
});

test('TR-07 initializes an encoded space from the URL and sends the existing list query', async () => {
  const fetch = vi.fn().mockResolvedValue(jsonResponse(makeTrashListFixture()));
  vi.stubGlobal('fetch', fetch);
  mount({ search: '?space=eng%20%2F%26&keep=1' });
  await screen.findByText('Work plan');
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/trash?space=eng+%2F%26&limit=100&offset=0', expect.objectContaining({ signal: expect.any(AbortSignal) }));
  expect(screen.queryByLabelText('Keep deleted items (days)')).toBeNull();
});

test('TR-07 date and kind controls reach the server with the space, limit and reset offset', async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(makeTrashListFixture())));
  vi.stubGlobal('fetch', fetch);
  mount({ search: '?space=eng' });
  await screen.findByText('Work plan');
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-08-01' } });
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-08-31' } });
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'folder' } });
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(4);
  });
  expect(fetch.mock.calls[3][0]).toBe('/api/trash?space=eng&kind=folder&from=2026-08-01&to=2026-08-31&limit=100&offset=0');
});

const valid = makeTrashListFixture();

const item = makeTrashItemFixture();

test.each([
  ['null', null],
  ['missing items', { total: 0, spaces: [] }],
  ['non-array items', { ...valid, items: {} }],
  ['string total', { ...valid, total: '2' }],
  ['wrong spaces', { ...valid, spaces: [1] }],
  ['null item', { ...valid, items: [null] }],
  ['unknown kind', { ...valid, items: [{ ...item, kind: 'image' }] }],
  ['missing path', { ...valid, items: [{ ...item, origPath: undefined }] }],
  ['numeric title', { ...valid, items: [{ ...item, title: 7 }] }],
  ['invalid deleter', { ...valid, items: [{ ...item, deletedBy: { id: 'u', name: 7 } }] }],
  ['wrong timestamp type', { ...valid, items: [{ ...item, deletedAt: 7 }] }],
  ['wrong children count', { ...valid, items: [{ ...item, childrenCount: '3' }] }],
  ['wrong restriction flag', { ...valid, items: [{ ...item, restricted: 'true' }] }],
] as const)('TR-05 rejects a list with %s before rendering rows', async (_name, body) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body)));
  mount();
  await screen.findByText('Failed to load the trash.');
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.queryByTestId('empty-state')).toBeNull();
});

test.each(['empty', 'invalid JSON', '204'] as const)('TR-05 rejects a successful %s list response', async (kind) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(kind === 'invalid JSON' ? '{bad' : null, { status: kind === '204' ? 204 : 200 })));
  mount();
  await screen.findByText('Failed to load the trash.');
  expect(screen.queryByRole('table')).toBeNull();
});

test('TR-05 accepts additional fields on lists, items and deleters', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(jsonResponse({ ...valid, future: true, items: [{ ...item, future: 'item', deletedBy: { id: 'u', name: 'Casey', future: 'user' } }] })),
  );
  mount();
  await screen.findByText('Work plan');
  expect(screen.getByText('Casey').textContent).toBe('Casey');
});

test.each([401, 403, 404, 500])('TR-01/03 HTTP %i ends loading and only 401 notifies the auth owner', async (status) => {
  const uninstall = installSession({ instance: 'adapter-test', generation: 1 }, () => {});
  const unauthorized = vi.fn();
  window.addEventListener(UNAUTHORIZED_EVENT, unauthorized);

  try {
    const fetch = vi.fn().mockResolvedValue(jsonResponse({ error: 'deliberate refusal' }, status));
    vi.stubGlobal('fetch', fetch);
    mount();
    await screen.findByText('Failed to load the trash.');
    expect(screen.queryByText('Loading…')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(unauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
    expect(fetch).toHaveBeenCalledTimes(1);
  } finally {
    window.removeEventListener(UNAUTHORIZED_EVENT, unauthorized);
    uninstall();
  }
});

test('TR-03 an offline network failure does not remain loading', async () => {
  resetConnectivityForTests({ state: 'offline' });
  const fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
  vi.stubGlobal('fetch', fetch);
  mount();
  await screen.findByText('Failed to load the trash.');
  expect(screen.queryByText('Loading…')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('TR-06 focus refresh does not overlap and preserves offset and all filters', async () => {
  vi.useFakeTimers();
  const held = deferredResponse();

  const fetch = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse({ ...valid, total: 101 }))
    .mockResolvedValueOnce(jsonResponse({ ...valid, total: 101 }))
    .mockReturnValueOnce(held.response);

  vi.stubGlobal('fetch', fetch);
  mount({ search: '?space=eng' });
  await vi.waitFor(() => {
    expect(screen.getByText('Work plan').textContent).toBe('Work plan');
  });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await vi.waitFor(() => {
    expect(screen.getByText('101–101 of 101').textContent).toBe('101–101 of 101');
  });
  window.dispatchEvent(new Event('focus'));
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  window.dispatchEvent(new Event('focus'));
  window.dispatchEvent(new Event('focus'));
  await vi.advanceTimersByTimeAsync(1000);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(fetch.mock.calls[2][0]).toBe('/api/trash?space=eng&limit=100&offset=100');
  expect(screen.getByText('Work plan').textContent).toBe('Work plan');
  held.release(jsonResponse({ ...valid, items: [], total: 0 }));
  await vi.waitFor(() => {
    expect(screen.getByTestId('empty-state').textContent).toContain('Deleted pages');
  });
});

test('TR-04/08 an older filter response cannot overwrite a newer list', async () => {
  vi.useFakeTimers();
  const held = deferredResponse();

  const fetch = vi
    .fn()
    .mockReturnValueOnce(held.response)
    .mockResolvedValueOnce(jsonResponse({ items: [], total: 0, spaces: ['eng', 'wiki'] }));

  vi.stubGlobal('fetch', fetch);
  const handle = mount({ search: '?space=eng' });
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  handle.changeSearch('?space=wiki');
  await vi.waitFor(() => {
    expect(screen.getByTestId('empty-state').textContent).toContain('Deleted pages');
  });
  held.release(jsonResponse(valid));
  await vi.advanceTimersByTimeAsync(1000);
  expect(screen.queryByText('Work plan')).toBeNull();
  expect(screen.getByLabelText('Space')).toHaveProperty('value', 'wiki');
});

test('TR-03 a failed new filter never presents old rows as its answer', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(valid))
    .mockResolvedValueOnce(jsonResponse({ error: 'failure' }, 500));

  vi.stubGlobal('fetch', fetch);
  mount();
  await screen.findByText('Work plan');
  fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'folder' } });
  await screen.findByText('Failed to load the trash.');
  expect(screen.queryByText('Work plan')).toBeNull();
});

test('TR-01/04 disposal aborts requests, ignores late results and stops focus and port listeners', async () => {
  vi.useFakeTimers();
  const held = deferredResponse();
  let signal: AbortSignal | null | undefined;

  const fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    signal = init?.signal;

    return held.response;
  });

  vi.stubGlobal('fetch', fetch);
  const handle = mount();
  await vi.waitFor(() => {
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  handle.dispose();
  await vi.waitFor(() => {
    expect(signal?.aborted).toBe(true);
  });
  held.release(jsonResponse(valid));
  window.dispatchEvent(new Event('focus'));
  handle.changeSearch('?space=wiki');
  await vi.advanceTimersByTimeAsync(1000);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('main')).toBeNull();
});
