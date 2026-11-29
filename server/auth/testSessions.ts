/**
 * Test fixtures for the integration tests: a real Better Auth session for a
 * user row, as the Cookie header a browser would send. The session goes
 * through Better Auth's own create path (and its hooks: a disabled or system
 * user gets none), so a test exercises the same session lookup as production.
 */
import { makeSignature } from 'better-auth/crypto';
import { getAuth } from './betterAuth.js';
import { EXPECTED_PRINCIPAL_HEADER } from '../../shared/expectedPrincipal.js';

export interface TestSession {
  /** `Cookie` header value, e.g. `sotai.session_token=<token>.<signature>`. */
  cookie: string;
  headers: Record<string, string>;
  /** The raw session token (what Identity reports as credentialId). */
  token: string;
}

export async function createTestSession(userId: string): Promise<TestSession> {
  const context = await getAuth().$context;
  const session = await context.internalAdapter.createSession(userId);

  if (!session) throw new Error(`Better Auth created no session for user ${userId}`);
  const cookie = await cookieForSessionToken(session.token);

  return { cookie, token: session.token, headers: { cookie, [EXPECTED_PRINCIPAL_HEADER]: `user:${userId}` } };
}

/** The Cookie header value of a new session for `userId`. */
export async function sessionCookieFor(userId: string): Promise<string> {
  return (await createTestSession(userId)).cookie;
}

/** The Cookie header value that carries an existing session token (signed as Better Auth signs it). */
export async function cookieForSessionToken(token: string): Promise<string> {
  const context = await getAuth().$context;
  const signature = await makeSignature(token, context.secret);

  return `${context.authCookies.sessionToken.name}=${encodeURIComponent(`${token}.${signature}`)}`;
}

/** Ends one session the way sign-out does (Better Auth's delete path, with its hooks). */
export async function endTestSession(token: string): Promise<void> {
  const context = await getAuth().$context;
  await context.internalAdapter.deleteSession(token);
}

/** Ends every session of the user (Better Auth's delete path, with its hooks). */
export async function endTestSessionsForUser(userId: string): Promise<void> {
  const context = await getAuth().$context;
  await context.internalAdapter.deleteUserSessions(userId);
}

/** Browser headers captured when this fixture admits the session user. */
export async function sessionHeadersFor(userId: string): Promise<Record<string, string>> {
  return (await createTestSession(userId)).headers;
}
