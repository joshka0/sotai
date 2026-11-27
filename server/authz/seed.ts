/** Pure port of authz/kernel/seed.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';

export function seedCount(scan: T.Fact[], rel: T.Relation, id: number): number {
  let count = 0;

  for (const h of scan) if (F.sameRelation(h.relation, rel) && h.object === id) count++;

  return count;
}

export function directoryValid(users: number[]): boolean {
  return users.every(u => u > 0);
}

export function seedUser(admin: number, users: number[], seed: T.Fact[], u: number): boolean {
  return u > 0 && (admin === u || S.natMember(users, u) || F.flag(seed, { $: 'KnownUser' }, u));
}

export function seedFact(all: T.Fact[], admin: number, users: number[], fact: T.Fact): boolean {
  if (fact.$ === 'Fact' && fact.relation.$ === 'KnownUser') {
    const u = fact.object;
    const z = fact.subject;
    const v = fact.value;

    return u > 0 && z === 0 && v === 0;
  }

  if (fact.$ === 'Fact' && fact.relation.$ === 'SyncedGroup') {
    const g = fact.object;
    const z = fact.subject;
    const v = fact.value;

    return g > 0 && z === 0 && v === 0;
  }

  if (fact.$ === 'Fact' && fact.relation.$ === 'SyncedUser') {
    const u = fact.object;
    const z = fact.subject;
    const v = fact.value;

    return seedUser(admin, users, all, u) && z === 0 && v === 0;
  }

  if (fact.$ === 'Fact' && fact.relation.$ === 'SyncDisabled') {
    const u = fact.object;
    const z = fact.subject;
    const v = fact.value;

    return seedUser(admin, users, all, u) && F.flag(all, { $: 'SyncedUser' }, u) && u !== admin && z === 0 && v === 0;
  }

  if (fact.$ === 'Fact' && fact.relation.$ === 'LocalDisabled') {
    const u = fact.object;
    const z = fact.subject;
    const v = fact.value;

    return seedUser(admin, users, all, u) && u !== admin && z === 0 && v === 0;
  }

  return false;
}

export function seedValid(scan: T.Fact[], all: T.Fact[], admin: number, users: number[]): boolean {
  return scan.every(h => seedFact(all, admin, users, h)) && admin > 0 && directoryValid(users);
}
