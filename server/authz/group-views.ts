/** Pure port of authz/kernel/group-views.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as R from './replay.js';
// These views take an authenticated user id; names remain native data.

export function managesGroup(xs: T.Fact[], u: number, g: number): boolean {
  return S.active(xs, u) && (S.admin(xs, u) || F.has(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: u, value: 0 }));
}

export function candidates(scan: T.Fact[]): number[] {
  return scan.filter(h => F.sameRelation(h.relation, { $: 'LocalGroup' }) || F.sameRelation(h.relation, { $: 'SyncedGroup' })).map(h => h.object);
}

export function visibleNames(ids: number[], xs: T.Fact[], u: number): number[] {
  return ids.filter(g => S.active(xs, u) && (S.member(xs, g, u) || managesGroup(xs, u, g)));
}

export function groupNames(state: T.State, user: number): number[] {
  return visibleNames(S.freshIds([0, ...candidates(R.snapshot(state))], []), R.snapshot(state), user);
}
// Direct edges are shown; Everyone's members are current active users.

export function members(scan: T.Fact[], xs: T.Fact[], g: number): T.Fact[] {
  let result: T.Fact[] = [];

  for (let i = scan.length - 1; i >= 0; i--) {
    const h = scan[i];

    if (g === 0) {
      if (F.sameRelation(h.relation, { $: 'KnownUser' }) && S.active(xs, h.object)) result = F.put(result, { $: 'Fact', relation: { $: 'MemberUser' }, object: 0, subject: h.object, value: 0 });
    } else if (h.object === g && (F.sameRelation(h.relation, { $: 'MemberUser' }) || F.sameRelation(h.relation, { $: 'MemberGroup' }))) result = F.put(result, h);
  }

  return result;
}

export function groupInfo(state: T.State, user: number, group: number): T.GroupAnswer {
  const xs = R.snapshot(state);

  return S.groupExists(xs, group) && managesGroup(xs, user, group) ? { $: 'GroupDetails', members: members(xs, xs, group), synced: F.flag(xs, { $: 'SyncedGroup' }, group) } : { $: 'GroupNotFound' };
}
