/**
 * Shared by the Sync write modules (syncUsers.ts, syncGroups.ts) and their two
 * callers: the SCIM routes (`via: 'scim'`) and the Graph reconciler
 * (`via: 'graph'`), and the membership step at a first Microsoft sign-in
 * (`via: 'signin'`, ADR 0043, entraSync/signinGroups.ts). No HTTP here: a caller maps a `SyncConflict` to its own
 * answer.
 */

/** The transport that ran a Sync write. Audit rows record it as `{actor: 'sync', via}`. */
export type Via = 'scim' | 'graph' | 'signin';

/** A Sync write that the directory data makes impossible, such as a work email that another account holds. The message is fixed text with no personal data. */
export class SyncConflict extends Error {}

export function syncAudit(via: Via, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ actor: 'sync', via, ...extra });
}
