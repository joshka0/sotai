import { captureSession, signalUnauthorized } from './fk/session/unauthorized';
import { EXPECTED_PRINCIPAL_HEADER, isExpectedPrincipalFailure } from '@shared/expectedPrincipal';
import { principalForWrite, ExpectedPrincipalError } from './expectedPrincipal';

/** One attempt. Callers retain ADR 0020's distinction between refusal and response loss. */
export async function principalFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return fetchWithPrincipal(input, init, principalForWrite);
}

/** The credential exchange and application transport share the wire precondition. */
export async function fetchWithPrincipal(
  input: RequestInfo | URL, init: RequestInit | undefined, declare: (expected?: string) => string,
): Promise<Response> {
  const stamp = captureSession();
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();

  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return fetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  const expected = declare(headers.get(EXPECTED_PRINCIPAL_HEADER) ?? undefined);
  headers.set(EXPECTED_PRINCIPAL_HEADER, expected);
  const response = await fetch(input, { ...init, headers });

  // A replacement session for the same user cannot rescue a refused write.
  if (response.status === 401 && expected !== 'anonymous') signalUnauthorized(stamp);

  if (response.status === 409) {
    const body: unknown = await response.clone().json().catch(() => undefined);

    if (isExpectedPrincipalFailure(body)) {
      signalUnauthorized(stamp);
      throw new ExpectedPrincipalError(body.reason);
    }
  }

  return response;
}
