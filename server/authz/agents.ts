/** Pure port of authz/kernel/agents.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as Facts from './facts.js';
import * as Tree from './tree.js';
import * as Roles from './roles.js';
import * as Anonymous from './anonymous.js';
import * as S from './subjects.js';

export function scopeMatch(scan: T.Fact[], xs: T.Fact[], agent: number, id: number): boolean {
  return scan.some(h => Facts.sameRelation(h.relation, { $: 'AgentScope' }) && h.object === agent && (Tree.nodeKind(xs, h.subject) === 2 || Tree.nodeKind(xs, h.subject) === 3) && Tree.alive(xs, h.subject) && Tree.beneath(xs, h.subject, id));
}

export function live(xs: T.Fact[], a: number): boolean {
  return Facts.exists(Facts.field(xs, { $: 'AgentOwner' }, a)) && !Facts.flag(xs, { $: 'AgentRevoked' }, a);
}
// Rule 64 uses the effective editor ceiling after the universal editor cap.

export function controlCeiling(xs: T.Fact[], a: number): boolean {
  return !Facts.flag(xs, { $: 'AgentBounded' }, a) && Facts.numberValue(Facts.field(xs, { $: 'AgentMaximum' }, a)) >= 3;
}

export function ownGrant(fuel: number, xs: T.Fact[], a: number, id: number): number {
  let rank = 0;

  while (fuel > 0) {
    fuel--;
    rank = Math.max(rank, Facts.grantValue(xs, { $: 'Agent', id: a }, id));

    if (id === 0 || Facts.flag(xs, { $: 'Restricted' }, id)) return rank;
    id = Tree.parent(xs, id);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return rank;
}

export function ceiling(xs: T.Fact[], a: number, id: number): number {
  return !Facts.flag(xs, { $: 'AgentBounded' }, a) || scopeMatch(xs, xs, a, id) ? Facts.numberValue(Facts.field(xs, { $: 'AgentMaximum' }, a)) : 0;
}

export function allowance(xs: T.Fact[], a: number, id: number): number {
  return Math.max(ceiling(xs, a, id), ownGrant(1 + xs.length, xs, a, id));
}

export function agentPrivate(xs: T.Fact[], a: number, id: number): number {
  return live(xs, a) ? Math.min(Roles.privateRole(xs, Facts.numberValue(Facts.field(xs, { $: 'AgentOwner' }, a)), id), Math.min(allowance(xs, a, id), 3)) : 0;
}

export function normalRole(xs: T.Fact[], a: number, now: number, id: number): number {
  return Math.min(Anonymous.userRole(xs, Facts.numberValue(Facts.field(xs, { $: 'AgentOwner' }, a)), now, { $: 'None' }, id), Math.min(allowance(xs, a, id), 3));
}

export function agentRole(xs: T.Fact[], a: number, now: number, link: Maybe<number>, id: number): number {
  return live(xs, a) && S.active(xs, Facts.numberValue(Facts.field(xs, { $: 'AgentOwner' }, a))) ? Math.max(normalRole(xs, a, now, id), Anonymous.publicRole(xs, now, link, id)) : 0;
}
