/** Pure port of authz/kernel/roles.bend. */
import type * as T from './types.js';
import * as Facts from './facts.js';
import * as Subjects from './subjects.js';
import * as Tree from './tree.js';
import { forObject } from './fact-index.js';

export function direct(scan: T.Fact[], xs: T.Fact[], u: number, id: number): number {
  let rank = 0;

  for (const h of forObject(scan, id)) rank = Math.max(rank, h.object === id && (Facts.sameRelation(h.relation, { $: 'GrantUser' }) && h.subject === u || Facts.sameRelation(h.relation, { $: 'GrantGroup' }) && Subjects.member(xs, h.subject, u)) ? h.value : 0);

  return rank;
}

export function inherited(fuel: number, xs: T.Fact[], u: number, id: number): number {
  let rank = 0;

  while (fuel > 0) {
    fuel--;
    rank = Math.max(rank, direct(xs, xs, u, id));

    if (id === 0 || Facts.flag(xs, { $: 'Restricted' }, id)) return rank;
    id = Tree.parent(xs, id);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return rank;
}

export function privateRole(xs: T.Fact[], u: number, id: number): number {
  const fuel = 1 + xs.length;
  const sp = Tree.spaceOf(fuel, xs, id);

  return Subjects.active(xs, u) && Tree.alive(xs, id) ? Math.max(inherited(fuel, xs, u, id), sp > 0 && inherited(fuel, xs, u, sp) === 4 ? 4 : 0) : 0;
}
