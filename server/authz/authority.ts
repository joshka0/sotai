/** Pure port of authz/kernel/authority.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as V from './views.js';
import * as D from './delegation.js';
import * as Exposure from './exposure.js';
// Mutations use the same current action check as external queries.

export function request(actor: T.Actor): T.Request {
  if (actor.$ === 'Person') {
    const u = actor.id;

    return { $: 'Request', subject: { $: 'User', id: u }, now: 0, link: { $: 'None' } };
  }

  if (actor.$ === 'Token') {
    const a = actor.id;

    return { $: 'Request', subject: { $: 'Agent', id: a }, now: 0, link: { $: 'None' } };
  }

  if (actor.$ === 'Sync') {
    return { $: 'Request', subject: { $: 'Anonymous' }, now: 0, link: { $: 'None' } };
  }

  if (actor.$ === 'SignIn') {
    return { $: 'Request', subject: { $: 'Anonymous' }, now: 0, link: { $: 'None' } };
  }

  throw new Error('Unreachable Bend pattern');
}

export function can(xs: T.Fact[], actor: T.Actor, action: T.Action, r: number): boolean {
  return V.can(xs, request(actor), action, r);
}

export function visible(xs: T.Fact[], actor: T.Actor, r: number): boolean {
  return V.visible(xs, request(actor), r);
}

export function allBelow(ids: number[], xs: T.Fact[], actor: T.Actor, root: number, action: T.Action): boolean {
  return ids.every(r => !(Tree.alive(xs, r) && Tree.beneath(xs, root, r)) || can(xs, actor, action, r));
}

export function remove(xs: T.Fact[], actor: T.Actor, r: number): T.Decision {
  return D.validThen(Tree.alive(xs, r) && r > 0, Tree.nodeKind(xs, r) === 2 ? D.requireAuthority(V.adminActor(xs, actor) || can(xs, actor, { $: 'Manage' }, r)) : allBelow(V.candidates(xs), xs, actor, r, { $: 'Read' }) ? D.requireAuthority(allBelow(V.candidates(xs), xs, actor, r, { $: 'Delete' })) : { $: 'Reject', reason: { $: 'NotFoundReason' } });
}

export function move(xs: T.Fact[], actor: T.Actor, r: number, d: number, now: number): T.Decision {
  return D.validThen(Tree.alive(xs, r) && Tree.nodeKind(xs, r) >= 3 && Tree.parentValid(xs, d, Tree.nodeKind(xs, r) === 4) && !Tree.beneath(xs, r, d), D.requireAuthority(can(xs, actor, { $: 'MoveContent' }, r) && can(xs, actor, { $: 'Create' }, d) && (!Exposure.widens(xs, r, d, now) || can(xs, actor, { $: 'Manage' }, r))));
}

export function ownerEqual(owner: Maybe<number>, u: number): boolean {
  if (owner.$ === 'None') {
    return false;
  }

  if (owner.$ === 'Some') {
    const v = owner.value;

    return v === u;
  }

  throw new Error('Unreachable Bend pattern');
}

export function ownerIs(xs: T.Fact[], actor: T.Actor, u: number): boolean {
  return ownerEqual(S.actorOwner(xs, actor), u);
}

export function tokenLinkAuthority(xs: T.Fact[], actor: T.Actor, r: number): boolean {
  if (actor.$ === 'Token') {
    return can(xs, actor, { $: 'Share' }, r);
  }

  if (actor.$ === 'Person') {
    return true;
  }

  if (actor.$ === 'Sync') {
    return false;
  }

  if (actor.$ === 'SignIn') {
    return false;
  }

  throw new Error('Unreachable Bend pattern');
}

export function revokeLink(xs: T.Fact[], actor: T.Actor, l: number): T.Decision {
  return D.validThen(F.exists(F.field(xs, { $: 'LinkTarget' }, l)), D.requireAuthority(ownerIs(xs, actor, F.numberValue(F.field(xs, { $: 'LinkCreator' }, l))) && tokenLinkAuthority(xs, actor, F.numberValue(F.field(xs, { $: 'LinkTarget' }, l))) || can(xs, actor, { $: 'Manage' }, F.numberValue(F.field(xs, { $: 'LinkTarget' }, l)))));
}
