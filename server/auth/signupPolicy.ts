import { productName } from '../theme/index.js';
/**
 * Who may get an account, decided inside Better Auth's `validateUserInfo`
 * hook (see betterAuth.ts) just before it creates a user:
 *
 *   - Email and password: only with a valid invitation for exactly that email
 *     (the invitation route opens the request context with its token), or,
 *     once per instance, for SOTAI_BOOTSTRAP_ADMIN_EMAIL. Both are claimed
 *     atomically here, so two requests can never redeem one of them twice.
 *   - Entra: any user of an allowed tenant (the `tid` claim of the verified ID
 *     token). A sign-in never links: an Entra sign-in for the email of a
 *     password account fails with `account_not_linked`, and the account stays
 *     as it was (`accountLinking.disableImplicitLinking`, betterAuth.ts).
 *
 * A signed-in user can link a Microsoft identity to their own account from
 * their settings (`/link-social`). When Microsoft sends them back, this hook
 * sees the link as `action: 'link-account'` and `admitMicrosoftLink` decides
 * (server/authorization/microsoftLink.pure.ts): an active, non-system user, an
 * allowed tenant, the same email, and no other Microsoft identity linked.
 *
 * The claim runs on its own connection, before Better Auth inserts the user in
 * its transaction. Sign-up checks that the email is free first, so the insert
 * that follows a successful claim does not fail on the email; if it fails for
 * another reason, the invitation stays used.
 */
import { query, queryOne } from '../db/pool.js';
import { claimInviteForEmail } from '../invites.js';
import { microsoftLinkDecision, type MicrosoftLinkRefusal } from '../authorization/microsoftLink.pure.js';
import { authConfig, ENTRA_PROVIDER_ID } from './config.js';
import { currentSignupState } from './signupState.js';

export interface Refusal {
  error: string;
  errorDescription: string;
}

const INVITATION_REQUIRED: Refusal = { error: 'invitation_required', errorDescription: 'Accounts are created by invitation only.' };

const INVITATION_INVALID: Refusal = {
  error: 'invitation_invalid',
  errorDescription: 'This invitation is not valid for this email address (expired, revoked, used, or for another address).',
};

export async function admitPasswordSignup(rawEmail: string): Promise<Refusal | undefined> {
  const email = rawEmail.trim().toLowerCase();
  const state = currentSignupState();

  if (!state) return INVITATION_REQUIRED;

  if (state.inviteToken) {
    const claimed = await claimInviteForEmail(state.inviteToken, email);

    if (!claimed) return INVITATION_INVALID;
    state.grant = { via: 'invite', email, inviteId: claimed.id, isAdmin: claimed.isAdmin, inviter: claimed.inviter, grants: claimed.grants };

    return undefined;
  }

  const bootstrap = authConfig().bootstrapAdminEmail;

  if (bootstrap && email === bootstrap) {
    const row = await queryOne<{ email: string }>(
      'INSERT INTO bootstrap_admin_claims (email) VALUES ($1) ON CONFLICT DO NOTHING RETURNING email',
      [email],
    );

    if (!row) return INVITATION_REQUIRED;
    state.grant = { via: 'bootstrap', email };

    return undefined;
  }

  return INVITATION_REQUIRED;
}

export function admitEntraIdentity(profile: Record<string, unknown>): Refusal | undefined {
  const entra = authConfig().entra;
  const tenant = typeof profile.tid === 'string' ? profile.tid.toLowerCase() : '';

  if (!entra || !entra.tenantIds.includes(tenant)) {
    return { error: 'tenant_not_allowed', errorDescription: `Your organization is not allowed to sign in to this ${productName()}.` };
  }

  return undefined;
}

const LINK_REFUSALS: Record<MicrosoftLinkRefusal, string> = {
  ACCOUNT_DISABLED: 'This account is disabled.',
  SYSTEM_ACCOUNT: 'A system account cannot link a Microsoft account.',
  unable_to_get_user_info: 'Microsoft did not return the object id of the account.',
  tenant_not_allowed: `Your organization is not allowed to sign in to this ${productName()}.`,
  email_does_not_match: 'The Microsoft account has a different email address.',
  microsoft_already_linked: 'This account is already linked to another Microsoft account.',
};

/**
 * Whether the signed-in user `userId` may link the Microsoft identity in `profile` (the verified ID token's claims)
 * whose email is `email`. Runs in the callback's transaction; the user row stays locked until it ends, so two links
 * of one user cannot both pass the "no other Microsoft identity" rule.
 */
export async function admitMicrosoftLink(userId: string, email: string, profile: Record<string, unknown>): Promise<Refusal | undefined> {
  const user = await queryOne<{ email: string; disabled: boolean; is_system: boolean }>(
    'SELECT email, disabled, is_system FROM users WHERE id = $1 FOR UPDATE', [userId]);

  const linked = await query<{ account_id: string }>('SELECT account_id FROM accounts WHERE user_id = $1 AND provider_id = $2', [userId, ENTRA_PROVIDER_ID]);

  const refusal = microsoftLinkDecision({
    user: user ? { email: user.email, disabled: user.disabled, isSystem: user.is_system } : null,
    identity: {
      email,
      tenant: typeof profile.tid === 'string' ? profile.tid : '',
      objectId: typeof profile.oid === 'string' ? profile.oid : '',
    },
    allowedTenants: authConfig().entra?.tenantIds ?? [],
    linkedObjectIds: linked.map(row => row.account_id),
  });

  return refusal ? { error: refusal, errorDescription: LINK_REFUSALS[refusal] } : undefined;
}
