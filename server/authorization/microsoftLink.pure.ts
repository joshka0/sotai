/**
 * Who may link a Microsoft (Entra) identity to their Sotai account. The
 * signed-in user starts the link in their settings; the decision runs when
 * Microsoft sends them back, just before Better Auth writes the `entra`
 * account row (server/auth/signupPolicy.ts `admitMicrosoftLink`).
 *
 * Better Auth itself also refuses a different email and an identity that is
 * already linked to another user (oauth2/link-account.mjs); this decision does
 * not depend on that.
 */

/** The machine code that the OAuth callback appends to the error address (`?error=`). */
export type MicrosoftLinkRefusal =
  | 'ACCOUNT_DISABLED'
  | 'SYSTEM_ACCOUNT'
  | 'unable_to_get_user_info'
  | 'tenant_not_allowed'
  | 'email_does_not_match'
  | 'microsoft_already_linked';

export interface MicrosoftLinkInput {
  /** The Sotai user who started the link, as stored now; null when the row is gone. */
  user: { email: string; disabled: boolean; isSystem: boolean } | null;
  /** The identity Microsoft returned: its email, tenant (`tid`) and object id (`oid`). */
  identity: { email: string; tenant: string; objectId: string };
  allowedTenants: readonly string[];
  /** The object ids of the `entra` accounts the user already has. */
  linkedObjectIds: readonly string[];
}

const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Null when the link may go ahead, else the refusal. */
export function microsoftLinkDecision({ user, identity, allowedTenants, linkedObjectIds }: MicrosoftLinkInput): MicrosoftLinkRefusal | null {
  if (!user || user.disabled) return 'ACCOUNT_DISABLED';

  if (user.isSystem) return 'SYSTEM_ACCOUNT';

  // Entra delegated tokens find the user by the object id: an identity without one is of no use.
  if (!OBJECT_ID.test(identity.objectId)) return 'unable_to_get_user_info';

  if (!allowedTenants.includes(identity.tenant.toLowerCase())) return 'tenant_not_allowed';

  if (identity.email === '' || identity.email.toLowerCase() !== user.email.toLowerCase()) return 'email_does_not_match';
  // One Microsoft identity per user. Linking the same identity again only refreshes its tokens.
  const objectId = identity.objectId.toLowerCase();

  if (linkedObjectIds.some(linked => linked.toLowerCase() !== objectId)) return 'microsoft_already_linked';

  return null;
}
