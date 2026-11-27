/** Pure port of authz/kernel/users.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
// Disable causes are independent; sync can clear only its own cause.

export function disable(xs: T.Fact[], actor: T.Actor, u: number): T.Fact[] {
  if (actor.$ === 'Sync') {
    return F.put(xs, { $: 'Fact', relation: { $: 'SyncDisabled' }, object: u, subject: 0, value: 0 });
  }

  return F.put(xs, { $: 'Fact', relation: { $: 'LocalDisabled' }, object: u, subject: 0, value: 0 });
}

export function enable(xs: T.Fact[], actor: T.Actor, u: number): T.Fact[] {
  if (actor.$ === 'Sync') {
    return F.put(F.remove(xs, { $: 'Fact', relation: { $: 'SyncDisabled' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'Active' }, object: u, subject: 0, value: 0 });
  }

  return F.put(F.remove(xs, { $: 'Fact', relation: { $: 'LocalDisabled' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'Active' }, object: u, subject: 0, value: 0 });
}

// R94/95: Entra `active: false` provisions a user that only the sync can enable.
export function provision(xs: T.Fact[], u: number, active: boolean): T.Fact[] {
  const known = F.put(F.put(F.put(xs, { $: 'Fact', relation: { $: 'KnownUser' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'Active' }, object: u, subject: 0, value: 0 }), { $: 'Fact', relation: { $: 'SyncedUser' }, object: u, subject: 0, value: 0 });

  return active ? known : F.put(known, { $: 'Fact', relation: { $: 'SyncDisabled' }, object: u, subject: 0, value: 0 });
}

export function owned(xs: T.Fact[], a: number, u: number): boolean {
  return F.exists(F.field(xs, { $: 'AgentOwner' }, a)) && F.numberValue(F.field(xs, { $: 'AgentOwner' }, a)) === u;
}

export function keep(xs: T.Fact[], u: number, f: T.Fact): boolean {
  if (f.$ === 'Fact') {
    const r = f.relation;
    const o = f.object;
    const who = f.subject;

    return !(o === u && (F.sameRelation(r, { $: 'KnownUser' }) || F.sameRelation(r, { $: 'Active' }) || F.sameRelation(r, { $: 'Admin' }) || F.sameRelation(r, { $: 'CreatorUser' }) || F.sameRelation(r, { $: 'SyncedUser' }) || F.sameRelation(r, { $: 'SyncDisabled' }) || F.sameRelation(r, { $: 'LocalDisabled' })) || who === u && (F.sameRelation(r, { $: 'GrantUser' }) || F.sameRelation(r, { $: 'MemberUser' }) || F.sameRelation(r, { $: 'GroupManager' }) || F.sameRelation(r, { $: 'RestrictGrant' }) || F.sameRelation(r, { $: 'FolderCreator' })) || owned(xs, o, u) && (F.sameRelation(r, { $: 'AgentOwner' }) || F.sameRelation(r, { $: 'AgentMaximum' }) || F.sameRelation(r, { $: 'AgentScope' }) || F.sameRelation(r, { $: 'AgentBounded' })) || F.sameRelation(r, { $: 'GrantAgent' }) && owned(xs, who, u));
  }

  throw new Error('Unreachable Bend pattern');
}

export function prune(scan: T.Fact[], xs: T.Fact[], u: number): T.Fact[] {
  return scan.filter(h => keep(xs, u, h));
}

export function reserveAgents(scan: T.Fact[], u: number, acc: T.Fact[]): T.Fact[] {
  for (const h of scan) if (h.relation.$ === 'AgentOwner' && h.subject === u) acc = F.put(acc, { $: 'Fact', relation: { $: 'AgentRevoked' }, object: h.object, subject: 0, value: 0 });

  return acc;
}

export function remove(xs: T.Fact[], u: number): T.Fact[] {
  return F.put(reserveAgents(xs, u, prune(xs, xs, u)), { $: 'Fact', relation: { $: 'UserDeleted' }, object: u, subject: 0, value: 0 });
}
// Revoke retains owner/ceiling history but removes all unusable grant tuples.

export function dropAgentGrants(xs: T.Fact[], a: number): T.Fact[] {
  return xs.filter(h => !(F.sameRelation(h.relation, { $: 'GrantAgent' }) && h.subject === a));
}
