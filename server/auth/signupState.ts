/**
 * Per-request state for the sign-up gate. Better Auth decides inside its own
 * call chain whether a user may be created (`user.validateUserInfo`) and with
 * which flags (`databaseHooks.user.create.before`); the HTTP mount and the
 * invitation route open this context around that call, so the two hooks can
 * read the invitation being redeemed and hand the decision to each other.
 *
 * Outside such a context (server code that inserts a user row directly, for
 * example a test fixture) neither hook runs, because no Better Auth endpoint
 * is called.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { InviteGrant } from '../invites.js';

/** Why a sign-up was admitted. Set by validateUserInfo, read by the create hook and the invitation route. */
export type SignupGrant =
  | { via: 'bootstrap'; email: string }
  | { via: 'invite'; email: string; inviteId: string; isAdmin: boolean; inviter: string; grants: InviteGrant[] };

export interface SignupState {
  /** The raw invitation token, when the request redeems one (POST /api/invite/:token/accept). */
  inviteToken?: string;
  grant?: SignupGrant;
  microsoft?: { objectId: string; tenant: string };
  signedInUser?: string;
  /** The user this request created (authorization/admission.ts `admit`); `synced` when the kernel marks it a synced user (no invitation, no bootstrap). */
  createdUser?: { id: string; synced: boolean };
  /** The user whose `entra` account row this request created: a Microsoft sign-up, or an explicit link (which creates no session). */
  linkedUser?: string;
}

const storage = new AsyncLocalStorage<SignupState>();

export function runWithSignupState<T>(state: SignupState, fn: () => Promise<T>): Promise<T> {
  return storage.run(state, fn);
}

export function currentSignupState(): SignupState | undefined {
  return storage.getStore();
}
