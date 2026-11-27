/** Pure port of authz/kernel/anonymous.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as Facts from './facts.js';
import * as Subjects from './subjects.js';
import * as Tree from './tree.js';
import * as Roles from './roles.js';

export function publicPath(fuel: number, xs: T.Fact[], id: number): boolean {
  if (fuel === 0) {
    return false;
  }

  if (fuel > 0) {
    const p = fuel - 1;

    return Facts.flag(xs, { $: 'Published' }, id) || (id === 0 || Facts.flag(xs, { $: 'Restricted' }, id) ? false : publicPath(p, xs, Tree.parent(xs, id)));
  }

  throw new Error('Unreachable Bend pattern');
}
// A restriction on the share target does not block the link; one below it does.

export function linkPath(fuel: number, xs: T.Fact[], target: number, id: number): boolean {
  if (fuel === 0) {
    return false;
  }

  if (fuel > 0) {
    const p = fuel - 1;

    return target === id || (id === 0 || Facts.flag(xs, { $: 'Restricted' }, id) ? false : linkPath(p, xs, target, Tree.parent(xs, id)));
  }

  throw new Error('Unreachable Bend pattern');
}

export function unexpired(deadline: Maybe<number>, now: number): boolean {
  if (deadline.$ === 'None') {
    return true;
  }

  if (deadline.$ === 'Some') {
    const d = deadline.value;

    return now < d;
  }

  throw new Error('Unreachable Bend pattern');
}

export function linkCreatorRole(xs: T.Fact[], l: number, target: number): number {
  return Roles.privateRole(xs, Facts.numberValue(Facts.field(xs, { $: 'LinkCreator' }, l)), target);
}

export function linkAccess(xs: T.Fact[], now: number, link: Maybe<number>, id: number): boolean {
  if (link.$ === 'None') {
    return false;
  }

  if (link.$ === 'Some') {
    const l = link.value;
    const target = Facts.numberValue(Facts.field(xs, { $: 'LinkTarget' }, l));

    return Facts.exists(Facts.field(xs, { $: 'LinkTarget' }, l)) && !Facts.flag(xs, { $: 'LinkRevoked' }, l) && linkCreatorRole(xs, l, target) >= 3 && unexpired(Facts.field(xs, { $: 'LinkExpiry' }, l), now) && linkPath(1 + xs.length, xs, target, id);
  }

  throw new Error('Unreachable Bend pattern');
}

export function publicRole(xs: T.Fact[], now: number, link: Maybe<number>, id: number): number {
  return Tree.alive(xs, id) && (publicPath(1 + xs.length, xs, id) || linkAccess(xs, now, link, id)) ? 1 : 0;
}

export function userRole(xs: T.Fact[], u: number, now: number, link: Maybe<number>, id: number): number {
  return Subjects.active(xs, u) ? Math.max(Roles.privateRole(xs, u, id), publicRole(xs, now, link, id)) : 0;
}
