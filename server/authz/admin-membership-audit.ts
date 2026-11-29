/** Pure port of authz/kernel/admin-membership-audit.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as V from './views.js';
import * as R from './replay.js';
import * as Groups from './group-views.js';
// Assigned membership survives account disable. Everyone still means active.

export function walk(fuel: number, xs: T.Fact[], frontier: number[], seen: number[], u: number): boolean {
  let pending = [...frontier];

  while (fuel > 0 && pending.length > 0) {
    fuel--;
    const g = pending.shift()!;

    if (g === 0 && S.active(xs, u) || F.has(xs, { $: 'Fact', relation: { $: 'MemberUser' }, object: g, subject: u, value: 0 })) return true;
    seen = [g, ...seen];
    pending = S.freshIds([...pending, ...S.groupChildren(S.memberEdges(xs, g))], seen);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return false;
}

export function belongs(xs: T.Fact[], g: number, u: number): boolean {
  return F.flag(xs, { $: 'KnownUser' }, u) && S.groupExists(xs, g) && walk(1 + xs.length, xs, [g], [], u);
}

export function flagIds(scan: T.Fact[], rel: T.Relation): number[] {
  return scan.filter(h => F.sameRelation(h.relation, rel)).map(h => h.object);
}

export function groupIds(old: T.Fact[], next: T.Fact[]): number[] {
  return S.freshIds([0, ...Groups.candidates(old), ...Groups.candidates(next)], []);
}

export function manager(xs: T.Fact[], g: number, u: number): boolean {
  return F.has(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: u, value: 0 });
}

export function snapshotGroups(ids: number[], xs: T.Fact[], u: number): T.AdminGroupState[] {
  const result: T.AdminGroupState[] = [];

  for (const g of ids) {
    const member = belongs(xs, g, u), managed = manager(xs, g, u);

    if (member || managed) result.push({ $: 'AdminGroupState', group: g, member, manager: managed });
  }

  return result;
}

export function same(a: boolean, b: boolean): boolean {
  return a && b || !a && !b;
}

export function groupChanges(ids: number[], old: T.Fact[], next: T.Fact[], u: number, actor: T.Actor): T.AdminMembershipEntry[] {
  const result: T.AdminMembershipEntry[] = [];

  for (const g of ids) if (!(same(belongs(old, g, u), belongs(next, g, u)) && same(manager(old, g, u), manager(next, g, u)))) result.push({ $: 'AdminGroupChanged', admin: u, group: g, was_member: belongs(old, g, u), member: belongs(next, g, u), was_manager: manager(old, g, u), manager: manager(next, g, u), actor });

  return result;
}

export function adminEntries(admins: number[], ids: number[], old: T.Fact[], next: T.Fact[], actor: T.Actor): T.AdminMembershipEntry[] {
  const result: T.AdminMembershipEntry[] = [];

  for (const u of admins) {
    if (!F.flag(old, { $: 'Admin' }, u) && F.flag(next, { $: 'Admin' }, u)) result.push({ $: 'AdminPromoted', admin: u, groups: snapshotGroups(ids, next, u), actor });
    result.push(...groupChanges(ids, old, next, u, actor));
  }

  return result;
}

function eventEntries(event: Extract<T.State, { $: 'Event' }>, old: T.Fact[], next: T.Fact[]): T.AdminMembershipEntry[] {
  return adminEntries(S.freshIds([...flagIds(old, { $: 'Admin' }), ...flagIds(next, { $: 'Admin' })], []), groupIds(old, next), old, next, event.actor);
}

// Newest event first. Each event's facts after it are the next event's facts before it.
export function events(state: T.State): T.AdminMembershipEntry[] {
  const chunks: T.AdminMembershipEntry[][] = [];
  let previous: { event: Extract<T.State, { $: 'Event' }>; before: T.Fact[] } | undefined;

  for (const step of R.history(state)) {
    if (previous) chunks.push(eventEntries(previous.event, previous.before, step.before));
    previous = step;
  }

  if (previous) chunks.push(eventEntries(previous.event, previous.before, R.snapshot(state)));

  return chunks.reverse().flat();
}

export function managedSpace(scan: T.Fact[], xs: T.Fact[], q: T.Request): boolean {
  return scan.some(h => h.relation.$ === 'Space' && Tree.alive(xs, h.object) && V.can(xs, q, { $: 'Manage' }, h.object));
}

export function reader(xs: T.Fact[], q: T.Request): boolean {
  if (q.$ === 'Request' && q.subject.$ === 'User') {
    const u = q.subject.id;
    const now = q.now;
    const link = q.link;

    return S.active(xs, u) && (S.admin(xs, u) || managedSpace(xs, xs, q));
  }

  return false;
}

export function audit(state: T.State, q: T.Request): T.AdminMembershipEntry[] {
  return reader(R.snapshot(state), q) ? events(state) : [];
}
