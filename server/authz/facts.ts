/** Pure port of authz/kernel/facts.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import { forObject } from './fact-index.js';

export function relationCode(r: T.Relation): number {
  if (r.$ === 'KnownUser') {
    return 0;
  }

  if (r.$ === 'Active') {
    return 1;
  }

  if (r.$ === 'Admin') {
    return 2;
  }

  if (r.$ === 'CreatorUser') {
    return 3;
  }

  if (r.$ === 'CreatorGroup') {
    return 4;
  }

  if (r.$ === 'LocalGroup') {
    return 5;
  }

  if (r.$ === 'SyncedGroup') {
    return 6;
  }

  if (r.$ === 'MemberUser') {
    return 7;
  }

  if (r.$ === 'MemberGroup') {
    return 8;
  }

  if (r.$ === 'GroupManager') {
    return 9;
  }

  if (r.$ === 'Space') {
    return 10;
  }

  if (r.$ === 'Folder') {
    return 11;
  }

  if (r.$ === 'Page') {
    return 12;
  }

  if (r.$ === 'Tombstone') {
    return 13;
  }

  if (r.$ === 'GrantUser') {
    return 14;
  }

  if (r.$ === 'GrantGroup') {
    return 15;
  }

  if (r.$ === 'Restricted') {
    return 16;
  }

  if (r.$ === 'Published') {
    return 17;
  }

  if (r.$ === 'AgentOwner') {
    return 18;
  }

  if (r.$ === 'AgentMaximum') {
    return 19;
  }

  if (r.$ === 'AgentScope') {
    return 20;
  }

  if (r.$ === 'AgentBounded') {
    return 21;
  }

  if (r.$ === 'AgentRevoked') {
    return 22;
  }

  if (r.$ === 'LinkTarget') {
    return 23;
  }

  if (r.$ === 'LinkCreator') {
    return 24;
  }

  if (r.$ === 'LinkExpiry') {
    return 25;
  }

  if (r.$ === 'LinkRevoked') {
    return 26;
  }

  if (r.$ === 'GrantAgent') {
    return 27;
  }

  if (r.$ === 'RestrictGrant') {
    return 28;
  }

  if (r.$ === 'UsedId') {
    return 29;
  }

  if (r.$ === 'SyncedUser') {
    return 30;
  }

  if (r.$ === 'GroupDeleted') {
    return 31;
  }

  if (r.$ === 'SyncDisabled') {
    return 32;
  }

  if (r.$ === 'LocalDisabled') {
    return 33;
  }

  if (r.$ === 'UserDeleted') {
    return 34;
  }

  if (r.$ === 'FolderCreator') {
    return 35;
  }

  throw new Error('Unreachable Bend pattern');
}

export function factEq(a: T.Fact, b: T.Fact): boolean {
  if (a.$ === 'Fact' && b.$ === 'Fact') {
    const r = a.relation;
    const o = a.object;
    const s = a.subject;
    const v = a.value;
    const t = b.relation;
    const p = b.object;
    const u = b.subject;
    const w = b.value;

    return sameRelation(r, t) && o === p && s === u && v === w;
  }

  throw new Error('Unreachable Bend pattern');
}

export function has(xs: T.Fact[], f: T.Fact): boolean {
  return forObject(xs, f.object).some(h => factEq(h, f));
}

export function remove(xs: T.Fact[], f: T.Fact): T.Fact[] {
  return xs.filter(h => !factEq(h, f));
}

export function put(xs: T.Fact[], f: T.Fact): T.Fact[] {
  return [f, ...remove(xs, f)];
}

export function flag(xs: T.Fact[], r: T.Relation, id: number): boolean {
  return has(xs, { $: 'Fact', relation: r, object: id, subject: 0, value: 0 });
}

export function field(xs: T.Fact[], r: T.Relation, id: number): Maybe<number> {
  for (const h of forObject(xs, id)) if (sameRelation(h.relation, r) && h.object === id) return { $: 'Some', value: h.subject };

  return { $: 'None' };
}

export function numberValue(x: Maybe<number>): number {
  if (x.$ === 'None') {
    return 0;
  }

  if (x.$ === 'Some') {
    const n = x.value;

    return n;
  }

  throw new Error('Unreachable Bend pattern');
}

export function exists(x: Maybe<number>): boolean {
  if (x.$ === 'None') {
    return false;
  }

  if (x.$ === 'Some') {
    return true;
  }

  throw new Error('Unreachable Bend pattern');
}

export function grantFact(grantee: T.Subject, resource: number, rank: number): Maybe<T.Fact> {
  if (grantee.$ === 'User') {
    const u = grantee.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'GrantUser' }, object: resource, subject: u, value: rank } };
  }

  if (grantee.$ === 'Group') {
    const g = grantee.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'GrantGroup' }, object: resource, subject: g, value: rank } };
  }

  if (grantee.$ === 'Agent') {
    const a = grantee.id;

    return { $: 'Some', value: { $: 'Fact', relation: { $: 'GrantAgent' }, object: resource, subject: a, value: rank } };
  }

  if (grantee.$ === 'Anonymous') {
    return { $: 'None' };
  }

  throw new Error('Unreachable Bend pattern');
}

export function addOptional(xs: T.Fact[], f: Maybe<T.Fact>): T.Fact[] {
  if (f.$ === 'None') {
    return xs;
  }

  if (f.$ === 'Some') {
    const v = f.value;

    return put(xs, v);
  }

  throw new Error('Unreachable Bend pattern');
}

export function removeOptional(xs: T.Fact[], f: Maybe<T.Fact>): T.Fact[] {
  if (f.$ === 'None') {
    return xs;
  }

  if (f.$ === 'Some') {
    const v = f.value;

    return remove(xs, v);
  }

  throw new Error('Unreachable Bend pattern');
}
// A field replaces every old value for its object; a grant key also has a subject.

export function sameRelation(a: T.Relation, b: T.Relation): boolean {
  return a.$ === b.$;
}

export function dropField(xs: T.Fact[], rel: T.Relation, object: number): T.Fact[] {
  return xs.filter(h => !(sameRelation(h.relation, rel) && h.object === object));
}

export function setField(xs: T.Fact[], rel: T.Relation, object: number, subject: number, value: number): T.Fact[] {
  return [{ $: 'Fact', relation: rel, object: object, subject: subject, value: value }, ...dropField(xs, rel, object)];
}

export function dropKey(xs: T.Fact[], key: T.Fact): T.Fact[] {
  return xs.filter(h => !(sameRelation(key.relation, h.relation) && key.object === h.object && key.subject === h.subject));
}

export function numberedGrant(g: T.Subject, object: number, rank: number): T.Fact {
  if (g.$ === 'User') {
    const u = g.id;

    return { $: 'Fact', relation: { $: 'GrantUser' }, object: object, subject: u, value: rank };
  }

  if (g.$ === 'Group') {
    const h = g.id;

    return { $: 'Fact', relation: { $: 'GrantGroup' }, object: object, subject: h, value: rank };
  }

  if (g.$ === 'Agent') {
    const a = g.id;

    return { $: 'Fact', relation: { $: 'GrantAgent' }, object: object, subject: a, value: rank };
  }

  if (g.$ === 'Anonymous') {
    return { $: 'Fact', relation: { $: 'GrantUser' }, object: object, subject: 0, value: rank };
  }

  throw new Error('Unreachable Bend pattern');
}

export function grantValue(xs: T.Fact[], g: T.Subject, object: number): number {
  for (const h of forObject(xs, object)) if (factEq(h, numberedGrant(g, object, h.value))) return h.value;

  return 0;
}
