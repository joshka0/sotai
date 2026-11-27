/** Pure port of authz/kernel/mutations.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as F from './facts.js';
import * as Tree from './tree.js';
// Every explicit assignment, including a same-role grant, retires restoration.

export function clearOrigin(xs: T.Fact[], g: T.Subject, r: number): T.Fact[] {
  if (g.$ === 'User') {
    const u = g.id;

    return F.dropKey(xs, { $: 'Fact', relation: { $: 'RestrictGrant' }, object: r, subject: u, value: 0 });
  }

  return xs;
}

export function writeGrant(xs: T.Fact[], g: T.Subject, r: number, rank: number): T.Fact[] {
  const base = F.dropKey(clearOrigin(xs, g, r), F.numberedGrant(g, r, rank));

  return rank === 0 ? base : F.put(base, F.numberedGrant(g, r, rank));
}

export function managerGrant(xs: T.Fact[], owner: Maybe<number>, r: number, origin: boolean): T.Fact[] {
  if (owner.$ === 'None') {
    return xs;
  }

  if (owner.$ === 'Some') {
    const u = owner.value;
    const previous = F.grantValue(xs, { $: 'User', id: u }, r);

    return origin && previous === 4 ? xs : origin ? F.setField(writeGrant(xs, { $: 'User', id: u }, r, 4), { $: 'RestrictGrant' }, r, u, previous) : writeGrant(xs, { $: 'User', id: u }, r, 4);
  }

  throw new Error('Unreachable Bend pattern');
}

export function previousRole(scan: T.Fact[], r: number, u: number): number {
  for (const h of scan) if (F.sameRelation(h.relation, { $: 'RestrictGrant' }) && h.object === r && h.subject === u) return h.value;

  return 0;
}

export function restoreOrigin(xs: T.Fact[], r: number, owner: Maybe<number>): T.Fact[] {
  if (owner.$ === 'None') {
    return xs;
  }

  if (owner.$ === 'Some') {
    const u = owner.value;

    return writeGrant(xs, { $: 'User', id: u }, r, previousRole(xs, r, u));
  }

  throw new Error('Unreachable Bend pattern');
}

export function unrestrict(xs: T.Fact[], r: number): T.Fact[] {
  return F.remove(restoreOrigin(xs, r, F.field(xs, { $: 'RestrictGrant' }, r)), { $: 'Fact', relation: { $: 'Restricted' }, object: r, subject: 0, value: 0 });
}

export function resourcePolicy(r: T.Relation): boolean {
  return F.sameRelation(r, { $: 'GrantUser' }) || F.sameRelation(r, { $: 'GrantGroup' }) || F.sameRelation(r, { $: 'GrantAgent' }) || F.sameRelation(r, { $: 'Restricted' }) || F.sameRelation(r, { $: 'RestrictGrant' }) || F.sameRelation(r, { $: 'Published' }) || F.sameRelation(r, { $: 'FolderCreator' });
}

export function linkRelation(r: T.Relation): boolean {
  return F.sameRelation(r, { $: 'LinkTarget' }) || F.sameRelation(r, { $: 'LinkCreator' }) || F.sameRelation(r, { $: 'LinkExpiry' }) || F.sameRelation(r, { $: 'LinkRevoked' });
}

export function keepAfterDelete(xs: T.Fact[], root: number, fact: T.Fact): boolean {
  if (fact.$ === 'Fact') {
    const rel = fact.relation;
    const o = fact.object;

    return !(resourcePolicy(rel) && Tree.beneath(xs, root, o) || linkRelation(rel) && F.exists(F.field(xs, { $: 'LinkTarget' }, o)) && Tree.beneath(xs, root, F.numberValue(F.field(xs, { $: 'LinkTarget' }, o))));
  }

  throw new Error('Unreachable Bend pattern');
}

export function pruneSubtree(scan: T.Fact[], xs: T.Fact[], root: number): T.Fact[] {
  return scan.filter(h => keepAfterDelete(xs, root, h));
}

export function tombstones(scan: T.Fact[], xs: T.Fact[], root: number, acc: T.Fact[]): T.Fact[] {
  for (const h of scan) if ((F.sameRelation(h.relation, { $: 'Space' }) || F.sameRelation(h.relation, { $: 'Folder' }) || F.sameRelation(h.relation, { $: 'Page' })) && Tree.beneath(xs, root, h.object)) acc = F.put(acc, { $: 'Fact', relation: { $: 'Tombstone' }, object: h.object, subject: 0, value: 0 });

  return acc;
}

export function deleteSubtree(xs: T.Fact[], r: number): T.Fact[] {
  return tombstones(xs, xs, r, pruneSubtree(xs, xs, r));
}

export function move(xs: T.Fact[], r: number, destination: number): T.Fact[] {
  return F.setField(xs, Tree.nodeKind(xs, r) === 3 ? { $: 'Folder' } : { $: 'Page' }, r, destination, 0);
}

export function groupEdges(xs: T.Fact[], g: number): T.Fact[] {
  return F.dropField(F.dropField(xs, { $: 'MemberUser' }, g), { $: 'MemberGroup' }, g);
}

export function deleteGroup(xs: T.Fact[], g: number): T.Fact[] {
  return [...xs.filter(h => !((F.sameRelation(h.relation, { $: 'LocalGroup' }) || F.sameRelation(h.relation, { $: 'SyncedGroup' }) || F.sameRelation(h.relation, { $: 'GroupManager' }) || F.sameRelation(h.relation, { $: 'CreatorGroup' }) || F.sameRelation(h.relation, { $: 'MemberUser' }) || F.sameRelation(h.relation, { $: 'MemberGroup' })) && h.object === g || (F.sameRelation(h.relation, { $: 'GrantGroup' }) || F.sameRelation(h.relation, { $: 'MemberGroup' })) && h.subject === g)), { $: 'Fact', relation: { $: 'GroupDeleted' }, object: g, subject: 0, value: 0 }];
}
