import { ApiError } from './api';
import { ExpectedPrincipalError } from './expectedPrincipal';
import { fetchOnce, isNetworkError, isReadRequest, retryDelays, shouldRetry, sleep, WriteOutcomeUnknownError } from './api-transport';
import {
  captureSession,
  captureSessionRevision,
  isCurrentSession,
  isCurrentSessionRevision,
  sessionSignal,
  signalUnauthorized,
} from './fk/session/unauthorized';
import { getConnectivity, reportRequest } from './offline/connectivity';

export async function request<T>(input: string, init?: RequestInit, options?: { retry?: boolean; session?: boolean }): Promise<T> {
  const origin = captureSession();
  const revision = captureSessionRevision();
  const stamp = options?.session === false ? null : origin;
  const sessionAbort = stamp ? sessionSignal(stamp) : undefined;
  const signal = init?.signal && sessionAbort ? AbortSignal.any([init.signal, sessionAbort]) : (init?.signal ?? sessionAbort);

  const assertCurrent = () => {
    signal?.throwIfAborted();

    if (stamp && !isCurrentSession(stamp)) throw new DOMException('Session retired', 'AbortError');
  };

  // FormData (asset upload) must NOT get a hand-set content-type — fetch
  // sets its own `multipart/form-data; boundary=...` from the FormData body,
  // and overriding it to application/json would break the upload server-side.
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const headers = init?.body && !isFormData ? { 'content-type': 'application/json', ...init.headers } : init?.headers;
  // A write may have committed even when its response is lost.
  const retryEligible = options?.retry !== false && (init?.method ?? 'GET').toUpperCase() === 'GET' && !isFormData;

  let res: Response;
  let attempt = 0;

  for (;;) {
    assertCurrent();

    try {
      res = await fetchOnce(input, { ...init, headers, signal });

      // Any answer at all — a 403 included — proves the server is reachable;
      // only a 5xx from the proxy says otherwise (offline/connectivity.ts).
      if (!signal?.aborted && isCurrentSessionRevision(revision)) reportRequest(res.status < 500);
    } catch (error) {
      if (error instanceof ExpectedPrincipalError) throw error;
      assertCurrent();

      if (isCurrentSessionRevision(revision) && isNetworkError(error)) reportRequest(false);

      // Retrying is for a hiccup. With the connection known to be down it is
      // four seconds of «Loading…» in front of an answer that is already
      // known (the owner, 29.09.2026: "if a page is not available offline,
      // say so, not 'loading'").
      if (retryEligible && isNetworkError(error) && attempt < retryDelays.length && getConnectivity() !== 'offline') {
        await sleep(retryDelays[attempt], signal);
        attempt++;
        continue;
      }

      throw error;
    }

    if (!res.ok && retryEligible && shouldRetry(res.status) && attempt < retryDelays.length) {
      await sleep(retryDelays[attempt], signal);
      attempt++;
      continue;
    }

    break;
  }

  if (!res.ok) {
    let message = res.statusText || `HTTP ${res.status}`;
    let parsedBody: unknown;

    try {
      parsedBody = (await res.json()) as { error?: string };
      const errorField = (parsedBody as { error?: string } | undefined)?.error;

      if (errorField) message = errorField;
    } catch {
      // Response wasn't JSON (or was empty) — keep the statusText fallback.
    }

    assertCurrent();

    if (res.status === 401) signalUnauthorized(stamp);
    throw new ApiError(res.status, message, parsedBody);
  }

  if (res.status === 204) {
    assertCurrent();

    return undefined as T;
  }

  let value: T;

  try {
    value = (await res.json()) as T;
  } catch (error) {
    assertCurrent();

    if (!isReadRequest(init) && isNetworkError(error)) throw new WriteOutcomeUnknownError(error);
    // 2xx with an empty/non-JSON body (e.g. a bare "OK" from login/logout) —
    // callers that need data re-fetch the canonical GET afterward anyway.
    value = undefined as T;
  }

  assertCurrent();

  return value;
}
