/** Pure port of authz/kernel/subjects.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as Facts from './facts.js';

export function active(xs: T.Fact[], u: number): boolean {
  return Facts.flag(xs, { $: 'KnownUser' }, u) && Facts.flag(xs, { $: 'Active' }, u) && !(Facts.flag(xs, { $: 'SyncDisabled' }, u) || Facts.flag(xs, { $: 'LocalDisabled' }, u));
}

export function admin(xs: T.Fact[], u: number): boolean {
  return active(xs, u) && Facts.flag(xs, { $: 'Admin' }, u);
}

export function groupExists(xs: T.Fact[], g: number): boolean {
  return g === 0 || Facts.flag(xs, { $: 'LocalGroup' }, g) || Facts.flag(xs, { $: 'SyncedGroup' }, g);
}

export function memberEdges(xs: T.Fact[], g: number): T.Fact[] {
  return xs.filter(h => Facts.sameRelation(h.relation, { $: 'MemberGroup' }) && h.object === g);
}

export function groupChildren(xs: T.Fact[]): number[] {
  return xs.map(h => h.subject);
}

export function natMember(xs: number[], n: number): boolean {
  return xs.some(h => h === n);
}

export function freshIds(ids: number[], seen: number[]): number[] {
  const result: number[] = [];
  const visited = new Set(seen);

  for (const h of ids) if (!visited.has(h)) { result.push(h); visited.add(h); }

  return result;
}

export function groupHit(xs: T.Fact[], g: number, target: number, users: boolean): boolean {
  if (users === true) {
    return active(xs, target) && (g === 0 || Facts.has(xs, { $: 'Fact', relation: { $: 'MemberUser' }, object: g, subject: target, value: 0 }));
  }

  if (users === false) {
    return g === target;
  }

  throw new Error('Unreachable Bend pattern');
}
// Each step visits a new group. The finite relation list bounds the search.

export function groupWalk(fuel: number, xs: T.Fact[], frontier: number[], seen: number[], target: number, users: boolean): boolean {
  let pending = [...frontier];

  while (fuel > 0 && pending.length > 0) {
    fuel--;
    const g = pending.shift()!;

    if (groupHit(xs, g, target, users)) return true;
    seen = [g, ...seen];
    pending = freshIds([...pending, ...groupChildren(memberEdges(xs, g))], seen);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return false;
}

export function member(xs: T.Fact[], g: number, u: number): boolean {
  return groupWalk(1 + xs.length, xs, [g], [], u, true);
}

export function containsGroup(xs: T.Fact[], g: number, child: number): boolean {
  return groupWalk(1 + xs.length, xs, [g], [], child, false);
}
// Identity resolution never uses a numeric sentinel for a missing person.

export function actorOwner(xs: T.Fact[], actor: T.Actor): Maybe<number> {
  if (actor.$ === 'Person') {
    const u = actor.id;

    return active(xs, u) ? { $: 'Some', value: u } : { $: 'None' };
  }

  if (actor.$ === 'Token') {
    const a = actor.id;

    return Facts.exists(Facts.field(xs, { $: 'AgentOwner' }, a)) && !Facts.flag(xs, { $: 'AgentRevoked' }, a) && active(xs, Facts.numberValue(Facts.field(xs, { $: 'AgentOwner' }, a))) ? Facts.field(xs, { $: 'AgentOwner' }, a) : { $: 'None' };
  }

  if (actor.$ === 'Sync') {
    return { $: 'None' };
  }

  if (actor.$ === 'SignIn') {
    return { $: 'None' };
  }

  throw new Error('Unreachable Bend pattern');
}
