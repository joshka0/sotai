/** Pure port of authz/kernel/space-directory.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as Tree from './tree.js';
import * as V from './views.js';
import * as R from './replay.js';
import * as S from './subjects.js';
// Only direct manager assignments enter this metadata; no content or child ids.

export function activeAssignment(xs: T.Fact[], fact: T.Fact): boolean {
  if (fact.$ === 'Fact' && fact.relation.$ === 'GrantUser') {
    const r = fact.object;
    const u = fact.subject;
    const rank = fact.value;

    return S.active(xs, u);
  }

  if (fact.$ === 'Fact' && fact.relation.$ === 'GrantGroup') {
    const r = fact.object;
    const g = fact.subject;
    const rank = fact.value;

    return S.groupExists(xs, g);
  }

  return false;
}

export function managers(scan: T.Fact[], xs: T.Fact[], space: number): T.Fact[] {
  return scan.filter(h => h.object === space && h.value === 4 && activeAssignment(xs, h) && (F.sameRelation(h.relation, { $: 'GrantUser' }) || F.sameRelation(h.relation, { $: 'GrantGroup' })));
}

export function scan(ids: number[], xs: T.Fact[], req: T.Request): T.SpaceInfo[] {
  return ids.filter(r => Tree.alive(xs, r) && Tree.nodeKind(xs, r) === 2 && V.visible(xs, req, r)).map(r => ({ $: 'SpaceInfo', resource: r, managers: V.signedIn(xs, req) ? managers(xs, xs, r) : [] }));
}

export function spaceDirectory(state: T.State, req: T.Request): T.SpaceInfo[] {
  return scan(V.candidates(R.snapshot(state)), R.snapshot(state), req);
}

export function ids(entries: T.SpaceInfo[]): number[] {
  return entries.map(h => h.resource);
}

export function managerPresent(entries: T.SpaceInfo[], space: number, assignment: T.Fact): boolean {
  return entries.some(h => h.resource === space && F.has(h.managers, assignment));
}
