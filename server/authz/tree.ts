/** Pure port of authz/kernel/tree.bend. */
import type * as T from './types.js';
import * as Facts from './facts.js';

export function nodeKind(xs: T.Fact[], id: number): number {
  return id === 0 ? 1 : Facts.exists(Facts.field(xs, { $: 'Space' }, id)) ? 2 : Facts.exists(Facts.field(xs, { $: 'Folder' }, id)) ? 3 : Facts.exists(Facts.field(xs, { $: 'Page' }, id)) ? 4 : 0;
}

export function parent(xs: T.Fact[], id: number): number {
  return Facts.numberValue(Facts.exists(Facts.field(xs, { $: 'Folder' }, id)) ? Facts.field(xs, { $: 'Folder' }, id) : Facts.field(xs, { $: 'Page' }, id));
}

export function alivePath(fuel: number, xs: T.Fact[], id: number): boolean {
  while (fuel > 0) {
    fuel--;

    if (!(nodeKind(xs, id) > 0) || Facts.flag(xs, { $: 'Tombstone' }, id)) return false;

    if (id === 0 || nodeKind(xs, id) === 2) return true;
    id = parent(xs, id);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return false;
}

export function alive(xs: T.Fact[], id: number): boolean {
  return alivePath(1 + xs.length, xs, id);
}

export function ancestor(fuel: number, xs: T.Fact[], above: number, id: number): boolean {
  while (fuel > 0) {
    fuel--;

    if (above === id) return true;

    if (id === 0) return false;
    id = parent(xs, id);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return false;
}

export function beneath(xs: T.Fact[], above: number, id: number): boolean {
  return ancestor(1 + xs.length, xs, above, id);
}

export function spaceOf(fuel: number, xs: T.Fact[], id: number): number {
  while (fuel > 0) {
    fuel--;

    if (nodeKind(xs, id) === 2 || id === 0) return id;
    id = parent(xs, id);
  }

  if (fuel < 0) throw new Error('Unreachable Bend pattern');

  return 0;
}

export function parentValid(xs: T.Fact[], p: number, page: boolean): boolean {
  return alive(xs, p) && (nodeKind(xs, p) === 2 || nodeKind(xs, p) === 3 || page && nodeKind(xs, p) === 4);
}

// Rule 137: a live folder or page directly below `r`, whoever can see it.
export function liveChild(scan: T.Fact[], xs: T.Fact[], r: number): boolean {
  for (const fact of scan) {
    if ((Facts.relationCode(fact.relation) === Facts.relationCode({ $: 'Folder' }) || Facts.relationCode(fact.relation) === Facts.relationCode({ $: 'Page' })) && fact.subject === r && alive(xs, fact.object)) return true;
  }

  return false;
}
