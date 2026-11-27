/**
 * Transient-503 fix — a PaaS redeploy briefly 502/503/504s every request
 * while the container restarts (~30-60s window). Reads may retry. A write
 * must never replay, because the first attempt may have committed.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './api';
import { request } from './api-request';
import { shouldRetry } from './api-transport';
import i18next from 'i18next';
import { UI_LANGUAGES } from '../i18n/languages';
import { loadLanguage } from '../i18n/load';
import { apiErrorText } from './errorText';
import { resetConnectivityForTests } from './offline/connectivity';

function jsonResponse(status: number, body: unknown, statusText = ''): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: async () => body,
  } as Response;
}

// Every language is under test, and only English ships in the entry bundle.
beforeAll(() => Promise.all(UI_LANGUAGES.map(loadLanguage)));

describe('shouldRetry', () => {
  it('flags only the transient-proxy statuses', () => {
    expect(shouldRetry(502)).toBe(true);
    expect(shouldRetry(503)).toBe(true);
    expect(shouldRetry(504)).toBe(true);
    expect(shouldRetry(500)).toBe(false);
    expect(shouldRetry(404)).toBe(false);
  });
});

describe('request retry (transient 502/503/504 during a redeploy)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    resetConnectivityForTests();
  });

  it.each(['PUT', 'DELETE', 'POST', 'PATCH'])('does not replay a lost %s response and reports an unknown outcome', async (method) => {
    vi.useFakeTimers();
    resetConnectivityForTests();
    const lostResponse = new TypeError('Failed to fetch');

    const fetchMock = vi.fn()
      .mockRejectedValueOnce(lostResponse)
      .mockResolvedValue(jsonResponse(200, { applied: true }));

    vi.stubGlobal('fetch', fetchMock);

    const pending = request('/api/example', { method }).catch((error: unknown) => error);
    await vi.runAllTimersAsync();
    const error = await pending;

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(error).toMatchObject({ name: 'WriteOutcomeUnknownError', outcome: 'unknown', cause: lostResponse });

    for (const language of UI_LANGUAGES) {
      const message = i18next.getResource(language, 'app', 'errors.writeOutcomeUnknown');
      expect(message, language).toBeTypeOf('string');
      const t = i18next.getFixedT(language, 'app');
      expect(apiErrorText(t, error, 'errors.status.unknown')).toBe(message);
    }
  });

  it.each(['PUT', 'DELETE'])('does not retry a %s after any retryable HTTP status', async (method) => {
    vi.useFakeTimers();

    for (const status of [502, 503, 504]) {
      const fetchMock = vi.fn().mockResolvedValue(jsonResponse(status, { error: 'unavailable' }));
      vi.stubGlobal('fetch', fetchMock);
      const pending = request('/api/example', { method }).catch((error: unknown) => error);
      await vi.runAllTimersAsync();
      expect(await pending).toMatchObject({ name: 'ApiError', status });
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it('retries a lost GET response after the existing first delay', async () => {
    vi.useFakeTimers();
    resetConnectivityForTests();

    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(jsonResponse(200, { spaces: [] }));

    vi.stubGlobal('fetch', fetchMock);
    const pending = api.listSpaces();
    await vi.advanceTimersByTimeAsync(399);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ spaces: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('keeps all read retry delays and stops after four HTTP attempts', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(503, { error: 'unavailable' }));
    vi.stubGlobal('fetch', fetchMock);
    const pending = api.listSpaces().catch((error: unknown) => error);
    let calls = 1;

    for (const delay of [400, 1000, 2500]) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      expect(fetchMock).toHaveBeenCalledTimes(calls);
      await vi.advanceTimersByTimeAsync(1);
      expect(fetchMock).toHaveBeenCalledTimes(++calls);
    }

    expect(await pending).toMatchObject({ name: 'ApiError', status: 503 });
  });

  it('does not mislabel a cancelled read as an unknown write', async () => {
    const cancelled = new DOMException('Cancelled', 'AbortError');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(cancelled));
    await expect(api.listSpaces()).rejects.toBe(cancelled);
  });

  it('reports an unknown write when the response body connection is lost', async () => {
    const lostBody = new TypeError('Connection closed');
    const response = jsonResponse(200, {});
    response.json = async () => { throw lostBody; };

    const fetchMock = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', fetchMock);
    await expect(request('/api/example', { method: 'PUT' })).rejects.toMatchObject({
      name: 'WriteOutcomeUnknownError', outcome: 'unknown', cause: lostBody,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps empty successful write responses valid', async () => {
    const response = jsonResponse(200, {});
    response.json = async () => { throw new SyntaxError('Empty response'); };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(request('/api/example', { method: 'PUT' })).resolves.toBeUndefined();
  });

  it('reports a lost upload response without replaying the multipart body', async () => {
    const lostResponse = new TypeError('Failed to fetch');
    const fetchMock = vi.fn().mockRejectedValue(lostResponse);
    vi.stubGlobal('fetch', fetchMock);
    const body = new FormData();
    await expect(request('/api/example', { method: 'PUT', body })).rejects.toMatchObject({
      name: 'WriteOutcomeUnknownError', cause: lostResponse,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const sent = fetchMock.mock.calls[0][1];
    const headers = new Headers(sent.headers);
    expect(headers.get('x-sotai-expected-principal')).toBe('anonymous');
    expect(headers.has('content-type')).toBe(false);
    expect(sent.body).toBe(body);
  });

  it('reports a lost anonymous write response without retrying', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    await expect(api.stopPublicAssistantRun('example', 'run', 'guest')).rejects.toMatchObject({
      name: 'WriteOutcomeUnknownError', outcome: 'unknown',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a GET after a 503 and returns the data once it succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(503, {}, 'Service Unavailable'))
      .mockResolvedValueOnce(jsonResponse(200, { spaces: [] }));

    vi.stubGlobal('fetch', fetchMock);

    const result = await api.listSpaces();

    expect(result).toEqual({ spaces: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry into a connection that is known to be down — the answer is already known', async () => {
    resetConnectivityForTests({ state: 'offline' });
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.listSpaces()).rejects.toBeInstanceOf(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    resetConnectivityForTests();
  });

  it('does not retry a POST on 503 — throws ApiError immediately', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(503, { error: 'temporarily unavailable' }, 'Service Unavailable'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.createApiToken({ name: 'retry test', scopes: ['read'] })).rejects.toThrow(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
