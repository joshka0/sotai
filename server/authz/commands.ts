/** Pure port of authz/kernel/commands.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as Replay from './replay.js';
import * as D from './delegation.js';
import * as Auth from './authority.js';
import * as Life from './lifecycle.js';
import * as Agents from './agents.js';
import * as Admission from './admission.js';
import { tokenGrantDecision } from '../authorization/tokenGrantDecision.pure.js';

// Rule 137: the recorded creator may restrict an empty, open folder while they can create in its current parent.
export function creatorRestricts(xs: T.Fact[], u: number, r: number): boolean {
  return Tree.nodeKind(xs, r) === 3 && F.exists(F.field(xs, { $: 'FolderCreator' }, r)) && F.numberValue(F.field(xs, { $: 'FolderCreator' }, r)) === u &&
    !F.flag(xs, { $: 'Restricted' }, r) && !Tree.liveChild(xs, xs, r) && Auth.can(xs, { $: 'Person', id: u }, { $: 'Create' }, Tree.parent(xs, r));
}

// Control changes require a person manager; tokens never acquire manager.

export function batchDecision(xs: T.Fact[], u: number, changes: T.SpaceChange[]): T.Decision {
  if (!S.admin(xs, u)) return { $: 'Reject', reason: { $: 'Forbidden' } };

  if (changes.length === 0) return { $: 'Reject', reason: { $: 'Invalid' } };
  const refusals: T.Refusal[] = [];
  changes.forEach((change, index) => {
    const valid = Tree.nodeKind(xs, change.space) === 2 && (change.grantee.$ === 'User' || change.grantee.$ === 'Group');
    const verdict = D.validThen(valid, D.grantDecision(xs, u, change.space, change.grantee, change.$ === 'SpaceGrant' ? change.role : 0, change.$ === 'SpaceRevoke'));
    const result = masked(xs, { $: 'Person', id: u }, Replay.changeCommand(change), verdict);

    if (result.$ === 'Reject') refusals.push({ $: 'Refusal', index, reason: result.reason });
  });

  return refusals.length === 0 ? { $: 'Permit' } : { $: 'Reject', reason: { $: 'BatchRefused', refusals } };
}

export function personDecision(xs: T.Fact[], u: number, cmd: T.Command, now: number): T.Decision {
  if (cmd.$ === 'AdminBatch') return batchDecision(xs, u, cmd.changes);

  if (cmd.$ === 'Grant') {
    const r = cmd.resource;
    const g = cmd.grantee;
    const v = cmd.role;

    return D.grantDecision(xs, u, r, g, v, false);
  }

  if (cmd.$ === 'Revoke') {
    const r = cmd.resource;
    const g = cmd.grantee;

    return D.grantDecision(xs, u, r, g, 0, true);
  }

  if (cmd.$ === 'Restrict') {
    const r = cmd.resource;

    return D.validThen(Tree.alive(xs, r) && Tree.nodeKind(xs, r) >= 3, D.requireAuthority(D.manages(xs, u, r) || creatorRestricts(xs, u, r)));
  }

  if (cmd.$ === 'Unrestrict') {
    const r = cmd.resource;

    return D.validThen(Tree.alive(xs, r) && Tree.nodeKind(xs, r) >= 3, D.requireAuthority(D.manages(xs, u, r)));
  }

  if (cmd.$ === 'Publish') {
    const r = cmd.resource;

    return D.validThen(Tree.alive(xs, r) && r > 0, D.requireAuthority(D.manages(xs, u, r)));
  }

  if (cmd.$ === 'Unpublish') {
    const r = cmd.resource;

    return D.validThen(Tree.alive(xs, r) && r > 0, D.requireAuthority(D.manages(xs, u, r)));
  }

  if (cmd.$ === 'CreateLink') {
    const r = cmd.resource;

    return D.validThen(Tree.alive(xs, r) && Tree.nodeKind(xs, r) >= 3, D.requireAuthority(Auth.can(xs, { $: 'Person', id: u }, { $: 'Share' }, r)));
  }

  if (cmd.$ === 'RevokeLink') {
    const l = cmd.id;

    return Auth.revokeLink(xs, { $: 'Person', id: u }, l);
  }

  if (cmd.$ === 'CreateSpace') {
    return D.requireAuthority(D.createsSpace(xs, u));
  }

  if (cmd.$ === 'CreateFolder') {
    const p = cmd.parent;

    return D.validThen(Tree.parentValid(xs, p, false), D.requireAuthority(Auth.can(xs, { $: 'Person', id: u }, { $: 'Create' }, p)));
  }

  if (cmd.$ === 'CreatePage') {
    const p = cmd.parent;

    return D.validThen(Tree.parentValid(xs, p, true), D.requireAuthority(Auth.can(xs, { $: 'Person', id: u }, { $: 'Create' }, p)));
  }

  if (cmd.$ === 'DeleteResource') {
    const r = cmd.id;

    return Auth.remove(xs, { $: 'Person', id: u }, r);
  }

  if (cmd.$ === 'MoveResource') {
    const r = cmd.id;
    const d = cmd.destination;

    return Auth.move(xs, { $: 'Person', id: u }, r, d, now);
  }

  if (cmd.$ === 'AddMember') {
    const g = cmd.group;
    const m = cmd.member;

    return D.membership(xs, g, m, true, F.has(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: u, value: 0 }), false);
  }

  if (cmd.$ === 'RemoveMember') {
    const g = cmd.group;
    const m = cmd.member;

    return D.membership(xs, g, m, false, F.has(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: u, value: 0 }), false);
  }

  return Life.person(xs, u, cmd);
}

export function tokenControl(xs: T.Fact[], a: number, owner_authority: boolean): T.Decision {
  return D.requireAuthority(owner_authority && Agents.controlCeiling(xs, a));
}

export function tokenMembershipFinish(xs: T.Fact[], g: number, m: T.Subject, add: boolean, d: T.Decision): T.Decision {
  if (d.$ === 'Permit') {
    return D.membership(xs, g, m, add, true, false);
  }

  if (d.$ === 'Reject') {
    const r = d.reason;

    return { $: 'Reject', reason: r };
  }

  throw new Error('Unreachable Bend pattern');
}

export function tokenMembership(xs: T.Fact[], a: number, g: number, m: T.Subject, add: boolean): T.Decision {
  return tokenMembershipFinish(xs, g, m, add, tokenControl(xs, a, F.has(xs, { $: 'Fact', relation: { $: 'GroupManager' }, object: g, subject: F.numberValue(F.field(xs, { $: 'AgentOwner' }, a)), value: 0 })));
}

export function tokenDecision(xs: T.Fact[], a: number, cmd: T.Command, now: number): T.Decision {
  if (cmd.$ === 'Grant') return tokenGrantDecision(xs, a, cmd.resource, cmd.grantee, cmd.role, false);

  if (cmd.$ === 'Revoke') return tokenGrantDecision(xs, a, cmd.resource, cmd.grantee, 0, true);

  if (cmd.$ === 'CreateFolder') {
    const p = cmd.parent;

    return D.validThen(Tree.parentValid(xs, p, false), D.requireAuthority(Auth.can(xs, { $: 'Token', id: a }, { $: 'Create' }, p)));
  }

  if (cmd.$ === 'CreatePage') {
    const p = cmd.parent;

    return D.validThen(Tree.parentValid(xs, p, true), D.requireAuthority(Auth.can(xs, { $: 'Token', id: a }, { $: 'Create' }, p)));
  }

  if (cmd.$ === 'CreateLink') {
    const r = cmd.resource;

    return D.validThen(Tree.alive(xs, r) && Tree.nodeKind(xs, r) >= 3, D.requireAuthority(Auth.can(xs, { $: 'Token', id: a }, { $: 'Share' }, r)));
  }

  if (cmd.$ === 'RevokeLink') {
    const l = cmd.id;

    return Auth.revokeLink(xs, { $: 'Token', id: a }, l);
  }

  if (cmd.$ === 'DeleteResource') {
    const r = cmd.id;

    return Auth.remove(xs, { $: 'Token', id: a }, r);
  }

  if (cmd.$ === 'MoveResource') {
    const r = cmd.id;
    const d = cmd.destination;

    return Auth.move(xs, { $: 'Token', id: a }, r, d, now);
  }

  if (cmd.$ === 'CreateSpace') {
    return tokenControl(xs, a, D.createsSpace(xs, F.numberValue(F.field(xs, { $: 'AgentOwner' }, a))));
  }

  if (cmd.$ === 'AddMember') {
    const g = cmd.group;
    const m = cmd.member;

    return tokenMembership(xs, a, g, m, true);
  }

  if (cmd.$ === 'RemoveMember') {
    const g = cmd.group;
    const m = cmd.member;

    return tokenMembership(xs, a, g, m, false);
  }

  return { $: 'Reject', reason: { $: 'Forbidden' } };
}

export function decision(xs: T.Fact[], actor: T.Actor, cmd: T.Command, now: number): T.Decision {
  if (actor.$ === 'Person') {
    const u = actor.id;

    return S.active(xs, u) ? personDecision(xs, u, cmd, now) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (actor.$ === 'Token') {
    const a = actor.id;

    return F.exists(S.actorOwner(xs, actor)) ? tokenDecision(xs, a, cmd, now) : { $: 'Reject', reason: { $: 'Forbidden' } };
  }

  if (actor.$ === 'Sync') {
    return Life.sync(xs, cmd);
  }

  if (actor.$ === 'SignIn') {
    return Admission.decision(xs, cmd);
  }

  throw new Error('Unreachable Bend pattern');
}
// Error masking considers both move endpoints, not just the source.

export function scopeTargets(scopes: Maybe<number[]>): number[] {
  if (scopes.$ === 'None') {
    return [];
  }

  if (scopes.$ === 'Some') {
    const roots = scopes.value;

    return roots;
  }

  throw new Error('Unreachable Bend pattern');
}

export function commandTargets(xs: T.Fact[], cmd: T.Command): number[] {
  if (cmd.$ === 'Grant') {
    const r = cmd.resource;
    const g = cmd.grantee;

    return [r];
  }

  if (cmd.$ === 'Revoke') {
    const r = cmd.resource;
    const g = cmd.grantee;

    return [r];
  }

  if (cmd.$ === 'Restrict') {
    const r = cmd.resource;

    return [r];
  }

  if (cmd.$ === 'Unrestrict') {
    const r = cmd.resource;

    return [r];
  }

  if (cmd.$ === 'Publish') {
    const r = cmd.resource;

    return [r];
  }

  if (cmd.$ === 'Unpublish') {
    const r = cmd.resource;

    return [r];
  }

  if (cmd.$ === 'CreateLink') {
    const r = cmd.resource;

    return [r];
  }

  if (cmd.$ === 'RevokeLink') {
    const l = cmd.id;

    return [F.numberValue(F.field(xs, { $: 'LinkTarget' }, l))];
  }

  if (cmd.$ === 'CreateFolder') {
    const p = cmd.parent;

    return [p];
  }

  if (cmd.$ === 'CreatePage') {
    const p = cmd.parent;

    return [p];
  }

  if (cmd.$ === 'DeleteResource') {
    const r = cmd.id;

    return [r];
  }

  if (cmd.$ === 'MoveResource') {
    const r = cmd.id;
    const d = cmd.destination;

    return [r, d];
  }

  if (cmd.$ === 'CreateAgent') {
    const rank = cmd.maximum;
    const scopes = cmd.scopes;

    return scopeTargets(scopes);
  }

  if (cmd.$ === 'EditAgent') {
    const rank = cmd.maximum;
    const scopes = cmd.scopes;

    return scopeTargets(scopes);
  }

  return [];
}

export function targetsVisible(xs: T.Fact[], actor: T.Actor, ids: number[]): boolean {
  return ids.every(r => Auth.visible(xs, actor, r));
}

export function masked(xs: T.Fact[], actor: T.Actor, cmd: T.Command, d: T.Decision): T.Decision {
  if (d.$ === 'Permit') {
    return { $: 'Permit' };
  }

  if (d.$ === 'Reject') {
    const reason = d.reason;

    return targetsVisible(xs, actor, commandTargets(xs, cmd)) ? { $: 'Reject', reason: reason } : { $: 'Reject', reason: { $: 'NotFoundReason' } };
  }

  throw new Error('Unreachable Bend pattern');
}

export function commitDecision(state: T.State, actor: T.Actor, cmd: T.Command, now: number, d: T.Decision): T.Outcome {
  if (d.$ === 'Permit') {
    return { $: 'Accepted', state: { $: 'Event', before: state, actor: actor, command: cmd, now: now } };
  }

  if (d.$ === 'Reject') {
    const reason = d.reason;

    return { $: 'Rejected', reason: reason };
  }

  throw new Error('Unreachable Bend pattern');
}

export function apply(state: T.State, actor: T.Actor, cmd: T.Command, now: number): T.Outcome {
  const xs = Replay.snapshot(state);

  return commitDecision(state, actor, cmd, now, masked(xs, actor, cmd, decision(xs, actor, cmd, now)));
}
