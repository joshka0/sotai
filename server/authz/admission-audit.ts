/** Pure port of authz/kernel/admission-audit.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as Tree from './tree.js';
import * as Admission from './admission.js';
// Fold left into newest-first audit order, including every dropped grant.

export function entries(xs: T.Fact[], inviter: number, u: number, grants: T.InvitationGrant[], space: number, acc: T.AuditEntry[]): T.AuditEntry[] {
  for (const h of grants) {
    const r = h.resource, rank = h.role;
    const entry: T.AuditEntry = Admission.canGive(xs, inviter, r, rank) ? { $: 'AuditEntry', actor: { $: 'Person', id: inviter }, command: { $: 'Grant', resource: r, grantee: { $: 'User', id: u }, role: rank } } : { $: 'InvitationGrantDropped', inviter, user: u, resource: r, role: rank };

    if (Tree.spaceOf(1 + xs.length, xs, r) === space) acc = [entry, ...acc];
  }

  return acc;
}

export function history(xs: T.Fact[], u: number, invite: Maybe<T.Invitation>, space: number, prefix: T.AuditEntry[]): T.AuditEntry[] {
  if (invite.$ === 'None') {
    return prefix;
  }

  if (invite.$ === 'Some' && invite.value.$ === 'Invitation') {
    const inviter = invite.value.inviter;
    const grants = invite.value.grants;

    return entries(xs, inviter, u, grants, space, prefix);
  }

  throw new Error('Unreachable Bend pattern');
}
