/**
 * The round trip of "Link Microsoft account" in the Settings dialog. The browser leaves for Microsoft and comes back to
 * the page it left, with `?microsoftLink=` added: `done`, or `failed` plus the `error` code that the server's OAuth
 * callback appends (server/auth/signupPolicy.ts `admitMicrosoftLink`, Better Auth's oauth2/link-account). The sidebar
 * reads that once when it starts, opens Settings with the result and takes the parameters off the address.
 */

export const LINK_PARAM = 'microsoftLink';

type Address = Readonly<{ pathname: string; search: string; hash: string }>;

const withParam = (address: Address, value: 'done' | 'failed'): string => {
  const params = new URLSearchParams(address.search);
  params.set(LINK_PARAM, value);

  return `${address.pathname}?${params.toString()}${address.hash}`;
};

/** Where Microsoft sends the browser back: the current page, marked with the outcome. */
export const linkReturnAddresses = (address: Address): { callbackURL: string; errorCallbackURL: string } => ({
  callbackURL: withParam(address, 'done'),
  errorCallbackURL: withParam(address, 'failed'),
});

/** The outcome of a link that brought the browser back here, and the address without its parameters; null on any other load. */
export const readLinkReturn = (address: Address): { error: string | null; url: string } | null => {
  const params = new URLSearchParams(address.search);
  const outcome = params.get(LINK_PARAM);

  if (outcome === null) return null;
  const error = outcome === 'done' ? null : (params.get('error') ?? 'unknown').slice(0, 80);

  for (const name of [LINK_PARAM, 'error', 'error_description']) params.delete(name);
  const query = params.toString();

  return { error, url: `${address.pathname}${query ? `?${query}` : ''}${address.hash}` };
};

/**
 * The message for each code a link can end with. A code without one shows the generic text with the code, so a user can
 * report it.
 */
const MESSAGES: Record<string, string> = {
  email_does_not_match: 'emailMismatch',
  tenant_not_allowed: 'tenant',
  account_already_linked_to_different_user: 'linkedElsewhere',
  microsoft_already_linked: 'alreadyLinked',
  ACCOUNT_DISABLED: 'notAllowed',
  SYSTEM_ACCOUNT: 'notAllowed',
  access_denied: 'cancelled',
  state_not_found: 'expired',
  state_mismatch: 'expired',
  state_invalid: 'expired',
  invalid_code: 'expired',
  no_code: 'expired',
};

export const linkErrorKey = (code: string): string => `settings.microsoft.error.${Object.hasOwn(MESSAGES, code) ? MESSAGES[code] : 'failed'}`;
