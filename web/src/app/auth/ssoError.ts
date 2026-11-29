import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';

const KEY = 'auth.login.ssoError.';

/**
 * Every `?error=<code>` that a Microsoft sign-in can end with, and the message that tells the user what happened.
 * Sources: the server's refusals (server/auth/signupPolicy.ts, the session hook in server/auth/betterAuth.ts),
 * Better Auth 1.7.11's OAuth callback (`api/routes/callback`, `oauth2/errors`, `oauth2/state`, `state`,
 * `oauth2/link-account`, `utils/validate-user-info`), and Microsoft's own
 * OAuth 2.0 error codes, which Better Auth passes through unchanged.
 */
const MESSAGES: Record<string, string> = {
  // The user, or their organization, did not approve.
  access_denied: 'cancelled',
  consent_required: 'consent',
  interaction_required: 'interaction',
  login_required: 'interaction',
  // Microsoft side.
  server_error: 'unavailable',
  temporarily_unavailable: 'unavailable',
  invalid_request: 'setup',
  unauthorized_client: 'setup',
  unsupported_response_type: 'setup',
  invalid_scope: 'setup',
  // The round trip broke: a stale or reused sign-in, or a sign-in that was not started here.
  state_not_found: 'expired',
  // The state of the round trip is missing, expired, or does not match the one this browser started (oauth2/state.mjs, state.mjs).
  state_mismatch: 'expired',
  state_invalid: 'expired',
  invalid_callback_request: 'expired',
  no_code: 'expired',
  invalid_code: 'expired',
  nonce_binding_missing: 'expired',
  issuer_missing: 'expired',
  issuer_mismatch: 'expired',
  unable_to_get_user_info: 'profile',
  email_not_found: 'noEmail',
  email_not_verified: 'noEmail',
  // Sotai's own rules.
  tenant_not_allowed: 'tenant',
  // Better Auth refuses to link Microsoft to a password account: account linking is off (server/auth/betterAuth.ts).
  account_not_linked: 'accountExists',
  signup_disabled: 'noAccount',
  signup_not_allowed: 'noAccount',
  ACCOUNT_DISABLED: 'disabled',
  SYSTEM_ACCOUNT: 'systemAccount',
  // Failures on our side: the message carries the code, so a user can report it.
  unable_to_create_user: 'failure',
  unable_to_create_session: 'failure',
  unable_to_link_account: 'failure',
  unable_to_update_account: 'failure',
  validation_context_missing: 'failure',
  email_does_not_match: 'failure',
  account_already_linked_to_different_user: 'failure',
  oauth_provider_not_found: 'failure',
  no_callback_url: 'failure',
  internal_server_error: 'failure',
  validation_failed: 'failure',
  validation_source_missing: 'failure',
};

export interface SsoError {
  /** Translation key of the message. Its text may use `{{code}}`. */
  key: string;
  /** The code from the address, shortened. */
  code: string;
  /** False for a code that has no message of its own: show the code beside the generic text. */
  known: boolean;
}

export function ssoError(rawCode: string): SsoError {
  const code = rawCode.slice(0, 80);
  const message = Object.hasOwn(MESSAGES, rawCode) ? MESSAGES[rawCode] : undefined;

  return message ? { key: KEY + message, code, known: true } : { key: `${KEY}generic`, code, known: false };
}

/** Reads `?error=` off the current URL once, strips it from the address bar (so a reload or a shared link never shows a stale error), and returns the error to show, or null. */
export function useSsoError(): SsoError | null {
  const [error, setError] = useState<SsoError | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get('error');

    if (!code) return;
    setError(ssoError(code));
    params.delete('error');
    params.delete('error_description');
    const query = params.toString();
    navigate({ pathname: location.pathname, search: query ? `?${query}` : '', hash: location.hash }, { replace: true });
  }, [location.pathname, location.search, location.hash, navigate]);

  return error;
}
