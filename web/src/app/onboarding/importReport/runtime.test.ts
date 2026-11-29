// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import i18next from 'i18next';
import { importReportSchema } from '@shared/contracts';
import { UNAUTHORIZED_EVENT, installSession } from '../../fk/session/unauthorized';
import { getConnectivity, resetConnectivityForTests } from '../../offline/connectivity';
import { deferredResponse, jsonResponse } from '../../fk/network.steps';
import { makeImportJobFixture, startImportReport } from './acceptance.steps';

const runtimes: ReturnType<typeof startImportReport>[] = [];

const mountReport = (jobId = 'job-a') => {
  const handle = startImportReport(jobId);
  runtimes.push(handle);

  return handle;
};

beforeEach(async () => { await i18next.changeLanguage('en'); resetConnectivityForTests(); });

afterEach(() => {
  for (const runtime of runtimes.splice(0)) runtime.dispose();
  vi.unstubAllGlobals(); vi.useRealTimers(); resetConnectivityForTests();
});

describe('import report response boundary through the real runtime and request adapter', () => {
  test('encodes the requested route id and renders the returned report', async () => {
    const jobId = 'job /?#%';
    const fetch = vi.fn().mockResolvedValue(jsonResponse(makeImportJobFixture({ id: jobId })));
    vi.stubGlobal('fetch', fetch); mountReport(jobId);
    await screen.findByRole('link', { name: 'Welcome' });
    expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/import/jobs/job%20%2F%3F%23%25', expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(screen.getByTestId('import-imported-count').textContent).toBe('2');
  });

  const job = makeImportJobFixture();

  const invalidBodies: [string, unknown][] = [
    ['null', null], ['array', []], ['missing required fields', { id: 'job-a' }],
    ['wrong id', { ...job, id: 'job-b' }], ['unknown status', { ...job, status: 'finished' }],
    ['string total', { ...job, total: '2' }], ['string done', { ...job, done: '1' }],
    ['numeric current title', { ...job, currentTitle: 1 }], ['numeric error', { ...job, error: 1 }],
    ['numeric target space', { ...job, targetSpace: 1 }], ['missing nullable field', { ...job, targetSpace: undefined }],
    ['invalid warnings', { ...job, warnings: [1] }], ['invalid boards', { ...job, boards: '1' }],
    ['unknown error code', { ...job, errorCode: 'expired' }], ['null report', { ...job, report: null }],
    ['missing report array', { ...job, report: { imported: [], skipped: [] } }],
    ['non-array imported', { ...job, report: { imported: {}, skipped: [], failed: [] } }],
    ['wrong imported url', { ...job, report: { imported: [{ id: 'p', title: 'Page', url: 1 }], skipped: [], failed: [] } }],
    ['missing imported title', { ...job, report: { imported: [{ id: 'p', url: '/s/eng/p/p' }], skipped: [], failed: [] } }],
    ['wrong skipped reason', { ...job, report: { imported: [], skipped: [{ title: 'Skip', reason: false, reasonCode: 'unsupported_file' }], failed: [] } }],
    ['missing failed reason', { ...job, report: { imported: [], skipped: [], failed: [{ title: 'Failure', reasonCode: 'commit_failed' }] } }],
  ];

  test.each(invalidBodies)('rejects %s before private rows reach the view', async (_name, body) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse(body)));
    mountReport();
    expect((await screen.findByRole('alert')).textContent).toBe('Something went wrong.');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByTestId('import-pages')).toBeNull();
  });

  test.each(['empty', 'invalid JSON', '204'] as const)('rejects a successful %s response', async kind => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(kind === 'invalid JSON' ? '{oops' : null, { status: kind === '204' ? 204 : 200 })));
    mountReport();
    expect((await screen.findByRole('alert')).textContent).toBe('Something went wrong.');
    expect(screen.queryByTestId('import-pages')).toBeNull();
  });

  test('accepts shared Zod report shapes and ignores extra response fields', async () => {
    const report = { imported: [{ id: '', title: 'Extra fields accepted', url: '/s/eng/p/extra', extra: true }], skipped: [{ title: '', reason: '', reasonCode: 'unsupported_file' }], failed: [], extra: 'future' };
    expect(importReportSchema.safeParse(report).success).toBe(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ ...job, report, extra: { version: 2 }, warnings: [], boards: 0, errorCode: 'notFound' })));
    mountReport();
    expect((await screen.findByRole('link', { name: 'Extra fields accepted' })).getAttribute('href')).toBe('/s/eng/p/extra');
    expect(screen.getByTestId('import-skipped-count').textContent).toBe('1');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test.each([
    [401, 'Please sign in — your session has ended.'],
    [403, "You don't have permission to do that."],
    [404, 'Not found.'],
    [500, 'Server error: deliberate failure'],
  ])('HTTP %i shows an error and only 401 notifies the auth owner', async (status, expectedText) => {
    const uninstall = installSession({ instance: 'adapter-test', generation: 1 }, () => {});
    const unauthorized = vi.fn();
    window.addEventListener(UNAUTHORIZED_EVENT, unauthorized);

    try {
      const fetch = vi.fn().mockResolvedValue(jsonResponse({ error: 'deliberate failure' }, Number(status)));
      vi.stubGlobal('fetch', fetch); mountReport();
      expect((await screen.findByRole('alert')).textContent).toBe(expectedText);
      expect(unauthorized).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
      expect(screen.queryByTestId('import-pages')).toBeNull();
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally { window.removeEventListener(UNAUTHORIZED_EVENT, unauthorized); uninstall(); }
  });

  test('a network failure ends loading and updates connectivity', async () => {
    resetConnectivityForTests({ state: 'offline' });
    const fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetch); mountReport();
    await screen.findByRole('alert');
    expect(screen.queryByRole('status')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1); expect(getConnectivity()).toBe('offline');
  });

  test('retries a transient 503 through the existing request adapter', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(jsonResponse({}, 503)).mockResolvedValueOnce(jsonResponse(job));
    vi.stubGlobal('fetch', fetch); mountReport();
    await screen.findByRole('link', { name: 'Welcome' });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(getConnectivity()).toBe('online');
  });

  test('a malformed response for a new route cannot reuse the previous report', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(jsonResponse(job)).mockResolvedValueOnce(jsonResponse({ ...job, id: 'job-b', report: null }));
    vi.stubGlobal('fetch', fetch);
    const handle = mountReport();
    await screen.findByRole('link', { name: 'Welcome' });
    handle.changeRoute('job-b');
    await screen.findByRole('alert');
    expect(screen.queryByTestId('import-pages')).toBeNull();
    expect(screen.queryByTestId('import-imported-count')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  test.each(['queued', 'running'] as const)('%s polls without overlap, then stops after completion', async status => {
    vi.useFakeTimers();
    const nextPoll = deferredResponse();

    const fetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse(makeImportJobFixture({ status, report: undefined })))
      .mockReturnValueOnce(nextPoll.response)
      .mockResolvedValueOnce(jsonResponse(job));

    vi.stubGlobal('fetch', fetch); mountReport();
    await vi.waitFor(() => { expect(screen.getByRole('status').textContent).toBe('Working…'); });
    await vi.advanceTimersByTimeAsync(3000);
    expect(fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetch).toHaveBeenCalledTimes(2);
    nextPoll.release(jsonResponse(makeImportJobFixture({ status: 'running', report: undefined })));
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => { expect(screen.getByRole('link', { name: 'Welcome' })).toBeTruthy(); });
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  test.each(['done', 'error', 401, 403] as const)('%s stops the real polling subscription', async status => {
    vi.useFakeTimers();

    const fetch = vi.fn().mockImplementation(() => Promise.resolve(typeof status === 'number'
      ? jsonResponse({ error: 'deliberate refusal' }, status)
      : jsonResponse(makeImportJobFixture({ status }))));

    vi.stubGlobal('fetch', fetch); mountReport();
    await vi.waitFor(() => {
      expect(typeof status === 'number' ? screen.getByRole('alert') : screen.getByTestId('import-pages')).toBeTruthy();
    });
    await vi.advanceTimersByTimeAsync(6000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  test.each([401, 403])('HTTP %i after a loaded report clears private rows and stops polling', async status => {
    vi.useFakeTimers();

    const fetch = vi.fn()
      .mockResolvedValueOnce(jsonResponse(makeImportJobFixture({ status: 'running' })))
      .mockResolvedValueOnce(jsonResponse({ error: 'deliberate refusal' }, status));

    vi.stubGlobal('fetch', fetch); mountReport();
    await vi.waitFor(() => { expect(screen.getByRole('link', { name: 'Welcome' })).toBeTruthy(); });
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => { expect(screen.getByRole('alert')).toBeTruthy(); });
    expect(screen.queryByTestId('import-pages')).toBeNull();
    expect(screen.queryByTestId('import-imported-count')).toBeNull();
    await vi.advanceTimersByTimeAsync(6000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  test('disposing during retry sleep prevents another network attempt', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse({}, 503)));
    vi.stubGlobal('fetch', fetch);
    const handle = mountReport();
    await vi.waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1); });
    handle.dispose();
    await vi.advanceTimersByTimeAsync(6000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('main')).toBeNull();
  });

  test('disposing a running report stops its pending poll timer', async () => {
    vi.useFakeTimers();
    const fetch = vi.fn().mockResolvedValue(jsonResponse(makeImportJobFixture({ status: 'running' })));
    vi.stubGlobal('fetch', fetch);
    const handle = mountReport();
    await vi.waitFor(() => { expect(screen.getByRole('link', { name: 'Welcome' })).toBeTruthy(); });
    handle.dispose();
    await vi.advanceTimersByTimeAsync(6000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('main')).toBeNull();
  });

  test('disposing the runtime aborts an active request and detaches the private report', async () => {
    const delayed = deferredResponse();
    let signal: AbortSignal | null | undefined;

    const fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      signal = init?.signal;

      return delayed.response;
    });

    vi.stubGlobal('fetch', fetch);
    const handle = mountReport();
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1); });
    handle.dispose();
    await waitFor(() => { expect(signal?.aborted).toBe(true); });
    expect(screen.queryByRole('main')).toBeNull();
    handle.changeRoute('job-b');
    delayed.release(jsonResponse(job));
    await Promise.resolve();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('main')).toBeNull();
  });
});
