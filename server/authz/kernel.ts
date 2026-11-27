/** Pure port of authz/Kernel.bend. */
import type * as T from './types.js';
import type { Maybe } from './types.js';
import * as Views from './views.js';
import * as Commands from './commands.js';
import * as Reachability from './reachability.js';
import * as Sessions from './sessions.js';
import * as GrantsView from './grants-view.js';
import * as SpaceDirectory from './space-directory.js';
import * as Audits from './audits.js';
import * as GroupViews from './group-views.js';
import * as AdminMembership from './admin-membership-audit.js';

export function check(state: T.State, req: T.Request, action: T.Action, resource: number): boolean {
  return Views.check(state, req, action, resource);
}

export function lookup(state: T.State, req: T.Request, action: T.Action, kind: T.ResourceType, within: Maybe<number>): T.LookupAnswer {
  return Views.lookup(state, req, action, kind, within);
}

export function apply(state: T.State, actor: T.Actor, command: T.Command, now: number): T.Outcome {
  return Commands.apply(state, actor, command, now);
}

export function reachable(state: T.State): boolean {
  return Reachability.reachable(state);
}

export function readAnswer(state: T.State, req: T.Request, resource: number): T.ReadAnswer {
  return Views.readAnswer(state, req, resource);
}

export function recheck(state: T.State, req: T.Request, resource: number): number {
  return Views.recheck(state, req, resource);
}

export function audit(state: T.State, req: T.Request, space: number): T.AuditEntry[] {
  return Audits.audit(state, req, space);
}

export function applyLive(state: T.State, actor: T.Actor, cmd: T.Command, now: number, sessions: T.LiveSession[]): T.LiveOutcome {
  return Sessions.applyLive(state, actor, cmd, now, sessions);
}

export function tick(state: T.State, now: number, sessions: T.LiveSession[]): T.LiveSession[] {
  return Sessions.tick(state, now, sessions);
}

export function listGrants(state: T.State, req: T.Request, resource: number): T.GrantAnswer {
  return GrantsView.listGrants(state, req, resource);
}

export function spaceDirectory(state: T.State, req: T.Request): T.SpaceInfo[] {
  return SpaceDirectory.spaceDirectory(state, req);
}

export function agentAudit(state: T.State, req: T.Request, agent: number): T.AuditEntry[] {
  return Audits.agentAudit(state, req, agent);
}

export function groupNames(state: T.State, user: number): number[] {
  return GroupViews.groupNames(state, user);
}

export function groupInfo(state: T.State, user: number, group: number): T.GroupAnswer {
  return GroupViews.groupInfo(state, user, group);
}
// Rules 85-87: one shared admin membership history.

export function adminMembershipAudit(state: T.State, req: T.Request): T.AdminMembershipEntry[] {
  return AdminMembership.audit(state, req);
}
