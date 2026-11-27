/** Pure port of authz/kernel/delegation.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as R from './roles.js';
import * as A from './agents.js';
import * as V from './views.js';

export function requireAuthority(ok: boolean): T.Decision {
  return ok ? { $: 'Permit' } : { $: 'Reject', reason: { $: 'Forbidden' } };
}

export function validThen(ok: boolean, answer: T.Decision): T.Decision {
  return ok ? answer : { $: 'Reject', reason: { $: 'Invalid' } };
}

export function grantTarget(xs: T.Fact[], g: T.Subject): boolean {
  const _matchedG = g;

  if (_matchedG.$ === 'User') {
    const u = _matchedG.id;

    return F.flag(xs, { $: 'KnownUser' }, u);
  }

  if (_matchedG.$ === 'Group') {
    const g = _matchedG.id;

    return S.groupExists(xs, g);
  }

  if (_matchedG.$ === 'Agent') {
    const a = _matchedG.id;

    return A.live(xs, a);
  }

  if (_matchedG.$ === 'Anonymous') {
    return false;
  }

  throw new Error('Unreachable Bend pattern');
}

export function manages(xs: T.Fact[], u: number, r: number): boolean {
  return R.privateRole(xs, u, r) === 4;
}

export function recover(xs: T.Fact[], u: number, r: number, g: T.Subject): boolean {
  return (g.$ === 'User' || g.$ === 'Group') && S.admin(xs, u) && Tree.alive(xs, r) && Tree.nodeKind(xs, r) === 2;
}
// Rule 77 hides foreign and missing agents identically.

export function agentKnownTo(xs: T.Fact[], u: number, a: number): boolean {
  return F.exists(F.field(xs, { $: 'AgentOwner' }, a)) && (S.admin(xs, u) || F.numberValue(F.field(xs, { $: 'AgentOwner' }, a)) === u);
}

export function granteeKnownTo(xs: T.Fact[], u: number, g: T.Subject): boolean {
  if (g.$ === 'Agent') {
    const a = g.id;

    return agentKnownTo(xs, u, a);
  }

  return true;
}
// Authority precedes shape checks; a failed reader cannot probe grant tuples.

export function grantDecision(xs: T.Fact[], u: number, r: number, g: T.Subject, rank: number, revoke: boolean): T.Decision {
  return manages(xs, u, r) || recover(xs, u, r, g) ? granteeKnownTo(xs, u, g) || revoke && F.grantValue(xs, g, r) > 0 ? validThen(Tree.alive(xs, r) && (grantTarget(xs, g) || revoke && F.grantValue(xs, g, r) > 0) && (revoke || rank >= 1 && rank <= 4), { $: 'Permit' }) : { $: 'Reject', reason: { $: 'NotFoundReason' } } : { $: 'Reject', reason: { $: 'Forbidden' } };
}

export function creatorGroups(scan: T.Fact[], xs: T.Fact[], u: number): boolean {
  return scan.some(h => F.sameRelation(h.relation, { $: 'CreatorGroup' }) && S.member(xs, h.object, u));
}

export function createsSpace(xs: T.Fact[], u: number): boolean {
  return S.active(xs, u) && (S.admin(xs, u) || F.flag(xs, { $: 'CreatorUser' }, u) || creatorGroups(xs, xs, u));
}

export function otherAdmin(scan: T.Fact[], xs: T.Fact[], u: number): boolean {
  return scan.some(h => F.sameRelation(h.relation, { $: 'Admin' }) && h.object !== u && S.active(xs, h.object));
}

export function lastAdmin(xs: T.Fact[], u: number): boolean {
  return S.admin(xs, u) && !otherAdmin(xs, xs, u);
}

export function removal(xs: T.Fact[], u: number): T.Decision {
  return validThen(F.flag(xs, { $: 'KnownUser' }, u), lastAdmin(xs, u) ? { $: 'Reject', reason: { $: 'LastAdmin' } } : { $: 'Permit' });
}

export function memberValid(xs: T.Fact[], who: T.Subject): boolean {
  if (who.$ === 'User') {
    const u = who.id;

    return F.flag(xs, { $: 'KnownUser' }, u);
  }

  if (who.$ === 'Group') {
    const g = who.id;

    return S.groupExists(xs, g);
  }

  return false;
}
// R7/90: sync accepts only Entra users and synced groups.

export function syncNestedMember(xs: T.Fact[], who: T.Subject): boolean {
  if (who.$ === 'User') {
    const u = who.id;

    return F.flag(xs, { $: 'SyncedUser' }, u);
  }

  if (who.$ === 'Group') {
    const g = who.id;

    return F.flag(xs, { $: 'SyncedGroup' }, g);
  }

  return true;
}

export function memberCycle(xs: T.Fact[], g: number, who: T.Subject): boolean {
  if (who.$ === 'Group') {
    const h = who.id;

    return S.containsGroup(xs, h, g);
  }

  return false;
}

export function membership(xs: T.Fact[], g: number, who: T.Subject, add: boolean, authorized: boolean, sync: boolean): T.Decision {
  return authorized ? g === 0 ? { $: 'Reject', reason: { $: 'SystemGroup' } } : !sync && F.flag(xs, { $: 'SyncedGroup' }, g) ? { $: 'Reject', reason: { $: 'SyncOnly' } } : validThen((sync ? F.flag(xs, { $: 'SyncedGroup' }, g) : F.flag(xs, { $: 'LocalGroup' }, g)) && memberValid(xs, who) && (!(sync && add) || syncNestedMember(xs, who)), add && memberCycle(xs, g, who) ? { $: 'Reject', reason: { $: 'Cycle' } } : requireAuthority(authorized)) : { $: 'Reject', reason: { $: 'Forbidden' } };
}

export function membersValid(xs: T.Fact[], g: number, members: T.Subject[]): boolean {
  return members.every(h => memberValid(xs, h) && syncNestedMember(xs, h) && !memberCycle(xs, g, h));
}

export function scopesValid(xs: T.Fact[], scopes: number[]): boolean {
  return scopes.every(r => Tree.alive(xs, r) && (Tree.nodeKind(xs, r) === 2 || Tree.nodeKind(xs, r) === 3));
}

export function ceilingValid(xs: T.Fact[], maximum: number, scopes: Maybe<number[]>): boolean {
  if (scopes.$ === 'None') {
    return maximum >= 1 && maximum <= 4;
  }

  if (scopes.$ === 'Some') {
    const ss = scopes.value;

    return maximum >= 1 && maximum <= 4 && scopesValid(xs, ss);
  }

  throw new Error('Unreachable Bend pattern');
}

export function scopeVisibility(xs: T.Fact[], u: number, roots: number[]): boolean {
  return roots.every(r => V.visible(xs, { $: 'Request', subject: { $: 'User', id: u }, now: 0, link: { $: 'None' } }, r));
}

export function ceilingVisible(xs: T.Fact[], u: number, scopes: Maybe<number[]>): boolean {
  if (scopes.$ === 'None') {
    return true;
  }

  if (scopes.$ === 'Some') {
    const roots = scopes.value;

    return scopeVisibility(xs, u, roots);
  }

  throw new Error('Unreachable Bend pattern');
}
