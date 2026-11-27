/**
 * Integration checks (ADR 0042, preflight): what one observed answer of an external service means for an
 * instance admin, and what follows from the recorded states. Pure: no I/O, no clock, no configuration.
 *
 * The first check is the Graph domain read (`GET /domains`) that verified email resolution needs (ADR 0036
 * amendment). Its permission is Domain.Read.All. Without it every email resolves to nobody.
 *
 * A reason or fix never holds a secret, a tenant id or directory data: only HTTP statuses and fixed text.
 */

export type CheckState = 'ok' | 'failing' | 'unknown';

/** One observed Graph read, from the shell's GraphError (entraSync/graphClient.ts). */
export type GraphRead =
  | { $: 'ok' }
  | { $: 'refused'; step: 'token' | 'request'; status: number }
  | { $: 'unreachable' }
  | { $: 'unreadable' };

export interface CheckVerdict { state: CheckState; reason: string | null; fix: string | null }

export const DOMAIN_READ_PERMISSION = 'Domain.Read.All';

const transient = (status: number) => status === 429 || status >= 500;

/** A refusal Sotai can name gives `failing` and a one-line fix; an answer that says nothing about consent gives `unknown`. */
export function graphDomainVerdict(read: GraphRead): CheckVerdict {
  switch (read.$) {
    case 'ok': return { state: 'ok', reason: null, fix: null };
    case 'unreachable': return { state: 'unknown', reason: 'Microsoft Graph did not answer.', fix: 'Check that the server can reach the Graph and sign-in hosts.' };
    case 'unreadable': return { state: 'unknown', reason: 'Microsoft Graph answered a body Sotai cannot read.', fix: null };
    case 'refused': {
      const { step, status } = read;

      if (transient(status)) return { state: 'unknown', reason: `Microsoft Graph answered ${status}; the check could not finish.`, fix: null };

      if (step === 'token') return {
        state: 'failing',
        reason: `The Graph token request answered ${status}: the client id, client secret or tenant id is wrong.`,
        fix: 'Check ENTRA_CLIENT_ID, ENTRA_CLIENT_SECRET and ENTRA_TENANT_ID against the app registration.',
      };

      if (status === 403) return {
        state: 'failing',
        reason: `Graph refused GET /domains (403): the app registration lacks the application permission ${DOMAIN_READ_PERMISSION}.`,
        fix: `Grant admin consent for ${DOMAIN_READ_PERMISSION} on the app registration.`,
      };

      return {
        state: 'failing',
        reason: `Graph answered GET /domains with ${status}.`,
        fix: `Check the Graph application permissions of the app registration, including ${DOMAIN_READ_PERMISSION}, and grant admin consent.`,
      };
    }
  }
}

/** The admin label of the domain check; a position, not a tenant id, tells several tenants apart. */
export function graphDomainLabel(position: number, tenants: number): string {
  return tenants > 1 ? `Microsoft Graph domain read, tenant ${position + 1} of ${tenants}` : 'Microsoft Graph domain read';
}

/** Email resolution cannot work while any tenant's domain read is known to fail. `unknown` does not block. */
export function emailSharingBlocked(states: readonly CheckState[]): boolean {
  return states.includes('failing');
}

/** Deploy check exit: 0 when every check is ok, 1 when one fails, 2 when none fails but one could not finish. */
export function deployExitCode(states: readonly CheckState[]): 0 | 1 | 2 {
  if (states.includes('failing')) return 1;

  return states.every(state => state === 'ok') ? 0 : 2;
}

export const EMAIL_SHARING_NOTICE = 'Sharing by email is unavailable: the Microsoft Graph domain check is failing. See Integration checks on the admin Access page for the fix.';

/**
 * The sotai_share_node notice. Only an instance admin learns the configuration state, and only when an email went
 * unresolved; everyone else keeps the masked "no such user" answer (ADR 0036).
 */
export function shareNotice(input: { isAdmin: boolean; blocked: boolean; unresolvedEmails: number }): string | undefined {
  return input.isAdmin && input.blocked && input.unresolvedEmails > 0 ? EMAIL_SHARING_NOTICE : undefined;
}
