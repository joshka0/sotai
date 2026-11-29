/** Pure port of authz/kernel/views.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as Facts from './facts.js';
import * as Subjects from './subjects.js';
import * as Tree from './tree.js';
import * as Anonymous from './anonymous.js';
import * as Agents from './agents.js';
import * as Replay from './replay.js';

export function grantedRole(xs: T.Fact[], req: T.Request, id: number): number {
  if (req.$ === 'Request' && req.subject.$ === 'User') {
    const u = req.subject.id;
    const now = req.now;
    const link = req.link;

    return Anonymous.userRole(xs, u, now, link, id);
  }

  if (req.$ === 'Request' && req.subject.$ === 'Agent') {
    const a = req.subject.id;
    const now = req.now;
    const link = req.link;

    return Agents.agentRole(xs, a, now, link, id);
  }

  if (req.$ === 'Request' && req.subject.$ === 'Anonymous') {
    const now = req.now;
    const link = req.link;

    return Anonymous.publicRole(xs, now, link, id);
  }

  if (req.$ === 'Request' && req.subject.$ === 'Group') {
    const now = req.now;
    const link = req.link;

    return 0;
  }

  throw new Error('Unreachable Bend pattern');
}

export function adminRead(xs: T.Fact[], req: T.Request, id: number): boolean {
  return req.subject.$ === 'User' && Subjects.admin(xs, req.subject.id) && Tree.alive(xs, id);
}

export function role(xs: T.Fact[], req: T.Request, id: number): number {
  return Math.max(grantedRole(xs, req, id), adminRead(xs, req, id) ? 1 : 0);
}

export function needed(action: T.Action): number {
  if (action.$ === 'Read') {
    return 1;
  }

  if (action.$ === 'Comment') {
    return 2;
  }

  if (action.$ === 'Create') {
    return 3;
  }

  if (action.$ === 'Edit') {
    return 3;
  }

  if (action.$ === 'MoveContent') {
    return 3;
  }

  if (action.$ === 'Delete') {
    return 3;
  }

  if (action.$ === 'Share') {
    return 3;
  }

  if (action.$ === 'Manage') {
    return 4;
  }

  if (action.$ === 'Audit') {
    return 4;
  }

  throw new Error('Unreachable Bend pattern');
}

export function can(xs: T.Fact[], req: T.Request, action: T.Action, id: number): boolean {
  if (action.$ === 'Audit') {
    return Tree.nodeKind(xs, id) === 2 && role(xs, req, id) === 4;
  }

  if (action.$ === 'Share') {
    return Tree.nodeKind(xs, id) >= 3 && role(xs, req, id) >= 3;
  }

  const other = action;

  return role(xs, req, id) >= needed(other);
}

export function check(state: T.State, req: T.Request, action: T.Action, resource: number): boolean {
  return can(Replay.snapshot(state), req, action, resource);
}

export function visible(xs: T.Fact[], req: T.Request, id: number): boolean {
  return can(xs, req, { $: 'Read' }, id);
}

export function typeCode(t: T.ResourceType): number {
  if (t.$ === 'InstanceType') {
    return 1;
  }

  if (t.$ === 'SpaceType') {
    return 2;
  }

  if (t.$ === 'FolderType') {
    return 3;
  }

  if (t.$ === 'PageType') {
    return 4;
  }

  throw new Error('Unreachable Bend pattern');
}

export function candidates(scan: T.Fact[]): number[] {
  return scan.filter(h => Facts.relationCode(h.relation) >= Facts.relationCode({ $: 'Space' }) && Facts.relationCode(h.relation) <= Facts.relationCode({ $: 'Page' })).map(h => h.object);
}

export function withinScope(xs: T.Fact[], within: Maybe<number>, id: number): boolean {
  if (within.$ === 'None') {
    return true;
  }

  if (within.$ === 'Some') {
    const root = within.value;

    return Tree.beneath(xs, root, id);
  }

  throw new Error('Unreachable Bend pattern');
}

export function scopeReadable(xs: T.Fact[], req: T.Request, within: Maybe<number>): boolean {
  if (within.$ === 'None') {
    return true;
  }

  if (within.$ === 'Some') {
    const root = within.value;

    return can(xs, req, { $: 'Read' }, root);
  }

  throw new Error('Unreachable Bend pattern');
}

export function lookupScan(ids: number[], xs: T.Fact[], req: T.Request, action: T.Action, kind: T.ResourceType, within: Maybe<number>): number[] {
  return ids.filter(id => withinScope(xs, within, id) && Tree.nodeKind(xs, id) === typeCode(kind) && can(xs, req, action, id));
}

export function lookup(state: T.State, req: T.Request, action: T.Action, kind: T.ResourceType, within: Maybe<number>): T.LookupAnswer {
  const xs = Replay.snapshot(state);

  return scopeReadable(xs, req, within) ? { $: 'Results', resources: lookupScan([0, ...candidates(xs)], xs, req, action, kind, within) } : { $: 'LookupNotFound' };
}

export function readAnswer(state: T.State, req: T.Request, resource: number): T.ReadAnswer {
  const xs = Replay.snapshot(state);

  return grantedRole(xs, req, resource) >= 1 ? { $: 'Found' } : adminRead(xs, req, resource) ? { $: 'FoundByAdminRead' } : { $: 'NotFound' };
}

export function listed(ids: number[], id: number): boolean {
  return ids.some(h => h === id);
}

export function listedResult(answer: T.LookupAnswer, id: number): boolean {
  if (answer.$ === 'Results') {
    const ids = answer.resources;

    return listed(ids, id);
  }

  if (answer.$ === 'LookupNotFound') {
    return false;
  }

  throw new Error('Unreachable Bend pattern');
}
// Rule 75 retains independent rights when a link stops contributing.

export function recheck(state: T.State, req: T.Request, resource: number): number {
  return role(Replay.snapshot(state), req, resource);
}

export function adminActor(xs: T.Fact[], actor: T.Actor): boolean {
  if (actor.$ === 'Person') {
    const u = actor.id;

    return Subjects.admin(xs, u);
  }

  return false;
}
// Anonymous readers do not receive space manager identities (rule 68).

export function signedIn(xs: T.Fact[], req: T.Request): boolean {
  if (req.$ === 'Request' && req.subject.$ === 'User') {
    const u = req.subject.id;
    const now = req.now;
    const link = req.link;

    return Subjects.active(xs, u);
  }

  if (req.$ === 'Request' && req.subject.$ === 'Agent') {
    const a = req.subject.id;
    const now = req.now;
    const link = req.link;

    return Agents.live(xs, a) && Subjects.active(xs, Facts.numberValue(Facts.field(xs, { $: 'AgentOwner' }, a)));
  }

  return false;
}
