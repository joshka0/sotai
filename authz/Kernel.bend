import Base
import ./kernel/types.bend as Types
import ./kernel/facts.bend as Facts
import ./kernel/subjects.bend as Subjects
import ./kernel/tree.bend as Tree
import ./kernel/roles.bend as Roles
import ./kernel/anonymous.bend as Anonymous
import ./kernel/agents.bend as Agents
import ./kernel/replay.bend as Replay
import ./kernel/views.bend as Views
import ./kernel/delegation.bend as Delegation
import ./kernel/commands.bend as Commands
import ./kernel/reachability.bend as Reachability
import ./kernel/sessions.bend as Sessions
import ./kernel/grants-view.bend as GrantsView
import ./kernel/space-directory.bend as SpaceDirectory
import ./kernel/audits.bend as Audits
import ./kernel/group-views.bend as GroupViews
import ./kernel/admin-membership-audit.bend as AdminMembership

def check(+state: Types.State, +req: Types.Request, +action: Types.Action, +resource: Nat) -> Bool:
  Views.check(state, req, action, resource)

def lookup(+state: Types.State, +req: Types.Request, +action: Types.Action, +kind: Types.ResourceType, +within: Maybe<&2, Nat>) -> Types.LookupAnswer:
  Views.lookup(state, req, action, kind, within)

def apply(+state: Types.State, +actor: Types.Actor, +command: Types.Command, +now: Nat) -> Types.Outcome:
  Commands.apply(state, actor, command, now)

def reachable(+state: Types.State) -> Bool:
  Reachability.reachable(state)

def read_answer(+state: Types.State, +req: Types.Request, +resource: Nat) -> Types.ReadAnswer:
  Views.read_answer(state, req, resource)

def recheck(+state: Types.State, +req: Types.Request, +resource: Nat) -> Nat:
  Views.recheck(state, req, resource)

def audit(+state: Types.State, +req: Types.Request, +space: Nat) -> List<&2, Types.AuditEntry>:
  Audits.audit(state, req, space)

def apply_live(+state: Types.State, +actor: Types.Actor, +cmd: Types.Command, +now: Nat, +sessions: List<&2, Types.LiveSession>) -> Types.LiveOutcome:
  Sessions.apply_live(state, actor, cmd, now, sessions)

def tick(+state: Types.State, +now: Nat, +sessions: List<&2, Types.LiveSession>) -> List<&2, Types.LiveSession>:
  Sessions.tick(state, now, sessions)

def list_grants(+state: Types.State, +req: Types.Request, +resource: Nat) -> Types.GrantAnswer:
  GrantsView.list_grants(state, req, resource)

def space_directory(+state: Types.State, +req: Types.Request) -> List<&2, Types.SpaceInfo>:
  SpaceDirectory.space_directory(state, req)

def agent_audit(+state: Types.State, +req: Types.Request, +agent: Nat) -> List<&2, Types.AuditEntry>:
  Audits.agent_audit(state, req, agent)

def group_names(+state: Types.State, +user: Nat) -> List<&2, Nat>:
  GroupViews.group_names(state, user)

def group_info(+state: Types.State, +user: Nat, +group: Nat) -> Types.GroupAnswer:
  GroupViews.group_info(state, user, group)

# Rules 85-87: one shared admin membership history.
def admin_membership_audit(+state: Types.State, +req: Types.Request) -> List<&2, Types.AdminMembershipEntry>:
  AdminMembership.audit(state, req)
