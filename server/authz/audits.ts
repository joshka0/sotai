/** Pure port of authz/kernel/audits.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as V from './views.js';
import * as R from './replay.js';
import * as A from './allocation.js';
import * as AdmissionAudit from './admission-audit.js';
// Content audit routing uses the event prefix.

// Rule 140: a person's access change on a folder or page enters the audit of its space.
export function contentChange(xs: T.Fact[], actor: T.Actor, space: number, r: number): boolean {
  return actor.$ === 'Person' && Tree.nodeKind(xs, space) === 2 && Tree.beneath(xs, space, r) && Tree.nodeKind(xs, r) >= 3;
}

export function spaceEntry(xs: T.Fact[], actor: T.Actor, cmd: T.Command, space: number): boolean {
  if (cmd.$ === 'Grant' || cmd.$ === 'Revoke') {
    const r = cmd.resource;

    return (actor.$ === 'Token' || V.adminActor(xs, actor)) && Tree.nodeKind(xs, space) === 2 && Tree.beneath(xs, space, r) || contentChange(xs, actor, space, r);
  }

  if (cmd.$ === 'Restrict' || cmd.$ === 'Unrestrict') {
    return contentChange(xs, actor, space, cmd.resource);
  }

  if (cmd.$ === 'CreateSpace') {
    return V.adminActor(xs, actor) && A.nextId(xs) === space;
  }

  if (cmd.$ === 'DeleteResource') {
    const r = cmd.id;

    return (V.adminActor(xs, actor) || Tree.nodeKind(xs, r) === 2) && Tree.spaceOf(1 + xs.length, xs, r) === space;
  }

  return false;
}

export function invitationEntries(xs: T.Fact[], cmd: T.Command, space: number, prefix: T.AuditEntry[]): T.AuditEntry[] {
  if (cmd.$ === 'FirstSignIn') {
    const u = cmd.user;
    const synced = cmd.synced;
    const invite = cmd.invitation;

    return AdmissionAudit.history(xs, u, invite, space, prefix);
  }

  return prefix;
}
// R88: preserve the moved subtree's direct grants to designated admins.

export function movedAdminGrants(scan: T.Fact[], xs: T.Fact[], item: number): T.Fact[] {
  return scan.filter(h => h.relation.$ === 'GrantUser' && F.flag(xs, { $: 'Admin' }, h.subject) && Tree.beneath(xs, item, h.object));
}

export function moveEntries(xs: T.Fact[], actor: T.Actor, cmd: T.Command, space: number, prefix: T.AuditEntry[]): T.AuditEntry[] {
  if (cmd.$ === 'MoveResource') {
    const r = cmd.id;
    const d = cmd.destination;
    const source = Tree.spaceOf(1 + xs.length, xs, r);
    const destination = Tree.spaceOf(1 + xs.length, xs, d);

    return !(source === destination) && space === destination ? [{ $: 'MovedAdminGrants', actor: actor, item: r, grants: movedAdminGrants(xs, xs, r) }, ...prefix] : prefix;
  }

  return prefix;
}

export function spaceEvents(state: T.State, space: number): T.AuditEntry[] {
  let result: T.AuditEntry[] = [];

  for (const { event, before: xs } of R.history(state)) {
    result = moveEntries(xs, event.actor, event.command, space, invitationEntries(xs, event.command, space, result));

    if (event.command.$ === 'AdminBatch') {
      for (const change of event.command.changes) {
        const command = R.changeCommand(change);

        if (spaceEntry(xs, event.actor, command, space)) result = [{ $: 'AuditEntry', actor: event.actor, command }, ...result];
      }
    }

    if (spaceEntry(xs, event.actor, event.command, space)) result = [{ $: 'AuditEntry', actor: event.actor, command: event.command }, ...result];
  }

  return result;
}

export function requestAdmin(xs: T.Fact[], req: T.Request): boolean {
  if (req.$ === 'Request' && req.subject.$ === 'User') {
    const u = req.subject.id;
    const now = req.now;
    const link = req.link;

    return S.admin(xs, u);
  }

  return false;
}

export function audit(state: T.State, req: T.Request, space: number): T.AuditEntry[] {
  const xs = R.snapshot(state);

  return V.check(state, req, { $: 'Audit' }, space) || Tree.nodeKind(xs, space) === 2 && F.flag(xs, { $: 'Tombstone' }, space) && requestAdmin(xs, req) ? spaceEvents(state, space) : [];
}
// Both owner and admin revocations enter the per-agent audit.

export function agentEvents(state: T.State, agent: number): T.AuditEntry[] {
  const result: T.AuditEntry[] = [];

  while (state.$ === 'Event') {
    if (state.command.$ === 'RevokeAgent' && state.command.id === agent) result.push({ $: 'AuditEntry', actor: state.actor, command: { $: 'RevokeAgent', id: agent } });
    state = state.before;
  }

  if (state.$ !== 'Genesis') throw new Error('Unreachable Bend pattern');

  return result;
}

export function agentReader(xs: T.Fact[], req: T.Request, agent: number): boolean {
  if (req.$ === 'Request' && req.subject.$ === 'User') {
    const u = req.subject.id;
    const now = req.now;
    const link = req.link;

    return S.active(xs, u) && (S.admin(xs, u) || F.exists(F.field(xs, { $: 'AgentOwner' }, agent)) && F.numberValue(F.field(xs, { $: 'AgentOwner' }, agent)) === u);
  }

  return false;
}

export function agentAudit(state: T.State, req: T.Request, agent: number): T.AuditEntry[] {
  return agentReader(R.snapshot(state), req, agent) ? agentEvents(state, agent) : [];
}
