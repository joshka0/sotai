/**
 * The Better Auth client: sign-in, sign-up, sign-out and the OAuth consent
 * for MCP connections, all at /api/auth/* on this origin (server/auth/http.ts).
 *
 * The oauth-provider client plugin adds the signed authorization query of the
 * current page to every POST. Because of that, a sign-in on the page that an
 * MCP authorization sent the browser to (`/login?…&sig=…`) continues that
 * authorization: the response is `{ redirect: true, url }` and the client
 * opens the url (the consent page, or the MCP client's callback).
 *
 * Sotai's own sign-in state still comes from GET /api/auth/state (api.ts).
 */
import { createAuthClient } from 'better-auth/client';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { ApiError } from '../api';
import { fetchOnce } from '../api-transport';

export const authClient = createAuthClient({
  // Same origin as the app; without it the client guesses a development address.
  baseURL: window.location.origin,
  basePath: '/api/auth',
  // The global fetch at call time, as api.ts uses it (not a reference captured when this module loads).
  fetchOptions: { customFetchImpl: fetchOnce, retry: 0 },
  plugins: [oauthProviderClient()],
});

/** The Better Auth provider id of "Sign in with Microsoft" (server/auth/config.ts ENTRA_PROVIDER_ID). */
export const MICROSOFT_PROVIDER_ID = 'entra';

interface AuthResult<T> {
  data: T | null;
  error: { status: number; statusText?: string; message?: string; code?: string } | null;
}

/**
 * Unwraps a Better Auth client result. A refusal becomes an ApiError, so the
 * screens show it through the same error text as every other request
 * (errorText.ts).
 */
export async function authCall<T>(call: Promise<AuthResult<T>>): Promise<T> {
  const { data, error } = await call;

  if (error) throw new ApiError(error.status, error.message || error.statusText || 'request failed', error);

  if (data === null) throw new ApiError(500, 'empty response from the sign-in server');

  return data;
}

/** True when the response asks the browser to go on to another address (the OAuth flow continues there). */
export function isRedirect(data: unknown): boolean {
  return typeof data === 'object' && data !== null && (data as { redirect?: unknown }).redirect === true;
}
