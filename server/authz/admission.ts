/** Pure port of authz/kernel/admission.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as Roles from './roles.js';
import * as M from './mutations.js';
// Verified invitations name previously issued content ids. Tombstones retain
// their space so a stale invitation can still produce an observable drop.

export function entriesValid(xs: T.Fact[], entries: T.InvitationGrant[]): boolean {
  return entries.every(h => Tree.nodeKind(xs, h.resource) >= 2 && h.role >= 1 && h.role <= 4);
}

export function invitationValid(xs: T.Fact[], invite: Maybe<T.Invitation>): boolean {
  if (invite.$ === 'None') {
    return true;
  }

  if (invite.$ === 'Some' && invite.value.$ === 'Invitation') {
    const inviter = invite.value.inviter;
    const entries = invite.value.grants;

    return inviter > 0 && entriesValid(xs, entries);
  }

  throw new Error('Unreachable Bend pattern');
}

export function decision(xs: T.Fact[], cmd: T.Command): T.Decision {
  if (cmd.$ === 'FirstSignIn') {
    const u = cmd.user;
    const synced = cmd.synced;
    const invite = cmd.invitation;

    return u > 0 && !(F.flag(xs, { $: 'KnownUser' }, u) || F.flag(xs, { $: 'UserDeleted' }, u)) && invitationValid(xs, invite) ? { $: 'Permit' } : { $: 'Reject', reason: { $: 'Invalid' } };
  }

  return { $: 'Reject', reason: { $: 'Forbidden' } };
}
// Check current authority from the prefix, before applying any invitation grant.

export function canGive(xs: T.Fact[], inviter: number, r: number, rank: number): boolean {
  return S.active(xs, inviter) && Tree.alive(xs, r) && Tree.nodeKind(xs, r) >= 2 && rank >= 1 && rank <= 4 && (Roles.privateRole(xs, inviter, r) === 4 || S.admin(xs, inviter) && Tree.nodeKind(xs, r) === 2);
}

export function grants(entries: T.InvitationGrant[], prefix: T.Fact[], acc: T.Fact[], inviter: number, user: number): T.Fact[] {
  for (const h of entries) if (canGive(prefix, inviter, h.resource, h.role)) acc = M.writeGrant(acc, { $: 'User', id: user }, h.resource, h.role);

  return acc;
}

export function redeem(xs: T.Fact[], acc: T.Fact[], u: number, invite: Maybe<T.Invitation>): T.Fact[] {
  if (invite.$ === 'None') {
    return acc;
  }

  if (invite.$ === 'Some' && invite.value.$ === 'Invitation') {
    const inviter = invite.value.inviter;
    const entries = invite.value.grants;

    return grants(entries, xs, acc, inviter, u);
  }

  throw new Error('Unreachable Bend pattern');
}

export function admit(xs: T.Fact[], u: number, synced: boolean, invite: Maybe<T.Invitation>): T.Fact[] {
  return redeem(xs, synced ? F.put(F.put(F.put(xs, { $: 'Fact', relation: { $: 'KnownUser' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'Active' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'SyncedUser' }, object: u, subject: 0, value: 0 }) : F.put(F.put(xs, { $: 'Fact', relation: { $: 'KnownUser' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'Active' }, object: u, subject: 0, value: 0 }), u, invite);
}
