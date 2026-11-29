import { principalFetch } from './principalFetch';

/** A lost response does not establish whether a write committed. */
export class WriteOutcomeUnknownError extends Error {
  readonly outcome = 'unknown';

  constructor(cause: unknown) {
    super('The server response was lost. The change may have been applied. Check the current state before you try again.', { cause });
    this.name = 'WriteOutcomeUnknownError';
  }
}

export function isReadRequest(init?: RequestInit): boolean {
  const method = (init?.method ?? 'GET').toUpperCase();

  return method === 'GET' || method === 'HEAD';
}

/** One transport attempt. Callers decide whether a read may retry. */
export async function fetchOnce(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');

  try {
    return await principalFetch(input, init);
  } catch (error) {
    if (!isReadRequest({ method }) && isNetworkError(error)) throw new WriteOutcomeUnknownError(error);
    throw error;
  }
}

/**
 * Statuses worth retrying: the PaaS proxy's own transient failures while a
 * container restarts mid-deploy (~30–60s window), not anything the app
 * server itself returned deliberately. Exported for the retry unit test.
 */
export function shouldRetry(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

/**
 * Pause before each retry attempt (index 0 = before the 2nd attempt, etc.),
 * chosen to span a typical redeploy restart window: 400ms + 1s + 2.5s ≈
 * 3.9s of retrying on top of the original attempt, 4 attempts total.
 * Exported for the retry unit test.
 */
export const retryDelays = [400, 1000, 2500];

export function sleep(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);

    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      reject(signal?.reason);
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** A network-level failure (offline, DNS, connection reset) — fetch rejects with this rather than resolving with a bad status. */
export function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || error instanceof WriteOutcomeUnknownError;
}
