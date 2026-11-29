/**
 * Account operations that touch both Sotai's user columns and Better Auth's
 * sign-in data: disabling a user, setting a password, redeeming an invitation,
 * and the bootstrap state the sign-in screen shows.
 */
import type { User } from '../../shared/contracts.js';
import { queryOne } from '../db/pool.js';
import { getAuth } from './betterAuth.js';
import { authConfig } from './config.js';
import { closeUserConnections } from './liveConnections.js';
import { runWithSignupState, type SignupGrant } from './signupState.js';
import * as store from './store.js';
import { authTransaction } from '../authorization/admission.js';
import { revokeUserRuns } from '../assistant/grantedRuns.js';

/**
 * Ends every session of the user, closes their open sockets, and deletes their
 * MCP OAuth tokens (a refresh token would otherwise mint new access tokens).
 * It first revokes the grants of the user's open assistant runs and ends them.
 * Personal access tokens stay: Identity refuses them while the user is
 * disabled, and they work again if the user is enabled again.
 */
export async function endAllSessions(userId: string): Promise<void> {
  revokeUserRuns(userId);
  const { internalAdapter, adapter } = await getAuth().$context;
  await internalAdapter.deleteUserSessions(userId);
  closeUserConnections(userId);

}

/**
 * Ends the user's browser sessions and closes their open sockets, so the next
 * sign-in goes through Microsoft (INTENT rule 100). Personal access tokens and
 * connected OAuth apps keep working.
 */
export async function endBrowserSessions(userId: string): Promise<void> {
  const { internalAdapter } = await getAuth().$context;
  await internalAdapter.deleteUserSessions(userId);
  closeUserConnections(userId);
}

/**
 * Applies an instance admin's change to a user. The caller has already refused
 * a change that would leave no active instance admin. Disabling ends the
 * user's sessions and sockets at once; tokens stop working because Identity
 * refuses every credential of a disabled user.
 */
export async function updateAccount(userId: string, patch: store.UpdateUserInput): Promise<User> {
  const user = await store.updateUser(userId, patch);

  if (patch.disabled === true) await endAllSessions(userId);

  return user;
}

/** Sets (or replaces) the user's email-and-password credential. */
export async function setPassword(userId: string, password: string): Promise<void> {
  const context = await getAuth().$context;
  const hash = await context.password.hash(password);
  const existing = await context.internalAdapter.findCredentialAccount(userId);

  if (existing) await context.internalAdapter.updatePassword(userId, hash);
  else await context.internalAdapter.linkAccount({ userId, providerId: 'credential', accountId: userId, password: hash });
}

/** True while FOLIO_BOOTSTRAP_ADMIN_EMAIL is set and has not signed up yet. */
export async function bootstrapOpen(): Promise<boolean> {
  const email = authConfig().bootstrapAdminEmail;

  if (!email) return false;
  const row = await queryOne<{ email: string }>('SELECT email FROM bootstrap_admin_claims WHERE email = $1', [email]);

  return row === undefined;
}

export interface InvitedSignUp {
  /** Better Auth's response: status, Set-Cookie of the new session, JSON body. */
  response: Response;
  grant: Extract<SignupGrant, { via: 'invite' }> | null;
}

/**
 * Signs up through Better Auth with an invitation. The sign-up gate
 * (signupPolicy.ts) claims the invitation for exactly this email inside the
 * same call; `grant` is set only when it did and the account was created.
 */
export async function signUpWithInvitation(token: string, body: { email: string; password: string; name: string }, headers: Headers): Promise<InvitedSignUp> {
  const state: { inviteToken: string; grant?: SignupGrant } = { inviteToken: token };

  const response = await authTransaction(() => runWithSignupState(state, () =>
    getAuth().api.signUpEmail({ body: { email: body.email, password: body.password, name: body.name }, headers, asResponse: true }),
  ));

  const grant = response.ok && state.grant?.via === 'invite' ? state.grant : null;

  return { response, grant };
}
