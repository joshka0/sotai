import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./agents.bend as A
import ./delegation.bend as D

def group_fresh(+xs: List<&2, T.Fact>, +g: Nat) -> Bool:
  Nat.is_gt(g, 0n) && Bool.not(S.group_exists(xs, g)) && Bool.not(F.flag(xs, T.GroupDeleted{}, g))

def creator_target(+xs: List<&2, T.Fact>, +g: T.Subject) -> Bool:
  match g:
    case T.User{u}: F.flag(xs, T.KnownUser{}, u)
    case T.Group{h}: S.group_exists(xs, h)
    case other: False{}

def manager_change(+xs: List<&2, T.Fact>, +u: Nat, +g: Nat, +v: Nat) -> T.Decision:
  Bool.pick(T.Decision, S.admin(xs, u), D.valid_then(S.group_exists(xs, g) && F.flag(xs, T.KnownUser{}, v), T.Permit{}), T.Reject{T.Forbidden{}})

def person(+xs: List<&2, T.Fact>, +u: Nat, +cmd: T.Command) -> T.Decision:
  match cmd:
    case T.CreateGroup{g, sync}: Bool.pick(T.Decision, S.admin(xs, u), D.valid_then(group_fresh(xs, g) && Bool.not(sync), T.Permit{}), T.Reject{T.Forbidden{}})
    case T.RenameGroup{g, name}: Bool.pick(T.Decision, S.admin(xs, u), Bool.pick(T.Decision, F.flag(xs, T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}}, D.valid_then(F.flag(xs, T.LocalGroup{}, g), T.Permit{})), T.Reject{T.Forbidden{}})
    case T.DeleteGroup{g}: Bool.pick(T.Decision, S.admin(xs, u), Bool.pick(T.Decision, F.flag(xs, T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}}, D.valid_then(F.flag(xs, T.LocalGroup{}, g), T.Permit{})), T.Reject{T.Forbidden{}})
    case T.AppointManager{g, v}: manager_change(xs, u, g, v)
    case T.RemoveManager{g, v}: manager_change(xs, u, g, v)
    case T.EnableUser{v}: D.valid_then(F.flag(xs, T.KnownUser{}, v), D.require(S.admin(xs, u) && Bool.not(F.flag(xs, T.SyncDisabled{}, v))))
    case T.DisableUser{v}: Bool.pick(T.Decision, S.admin(xs, u), D.removal(xs, v), T.Reject{T.Forbidden{}})
    case T.DeleteUser{v}: Bool.pick(T.Decision, S.admin(xs, u), D.removal(xs, v), T.Reject{T.Forbidden{}})
    case T.AddAdmin{v}: D.valid_then(F.flag(xs, T.KnownUser{}, v), D.require(S.admin(xs, u)))
    case T.RemoveAdmin{v}: Bool.pick(T.Decision, S.admin(xs, u), D.removal(xs, v), T.Reject{T.Forbidden{}})
    case T.GrantCreator{g}: Bool.pick(T.Decision, S.admin(xs, u), D.valid_then(creator_target(xs, g), T.Permit{}), T.Reject{T.Forbidden{}})
    case T.RevokeCreator{g}: Bool.pick(T.Decision, S.admin(xs, u), D.valid_then(creator_target(xs, g), T.Permit{}), T.Reject{T.Forbidden{}})
    case T.CreateAgent{maximum, scopes}: D.valid_then(D.ceiling_valid(xs, maximum, scopes) && D.ceiling_visible(xs, u, scopes), T.Permit{})
    case T.EditAgent{a, maximum, scopes}: Bool.pick(T.Decision, D.agent_known_to(xs, u, a), D.valid_then(A.live(xs, a) && D.ceiling_valid(xs, maximum, scopes) && D.ceiling_visible(xs, u, scopes), D.require(Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, a)), u))), T.Reject{T.NotFoundReason{}})
    case T.RevokeAgent{a}: Bool.pick(T.Decision, D.agent_known_to(xs, u, a), T.Permit{}, T.Reject{T.NotFoundReason{}})
    case other: T.Reject{T.Forbidden{}}

def sync(+xs: List<&2, T.Fact>, +cmd: T.Command) -> T.Decision:
  match cmd:
    case T.CreateGroup{g, synced}: D.valid_then(group_fresh(xs, g) && synced, T.Permit{})
    case T.RenameGroup{g, name}: D.valid_then(Nat.is_gt(g, 0n) && F.flag(xs, T.SyncedGroup{}, g), T.Permit{})
    case T.DeleteGroup{g}: D.valid_then(Nat.is_gt(g, 0n) && F.flag(xs, T.SyncedGroup{}, g), T.Permit{})
    case T.SetMembers{g, members}: D.valid_then(Nat.is_gt(g, 0n) && F.flag(xs, T.SyncedGroup{}, g) && D.members_valid(xs, g, members), T.Permit{})
    case T.AddMember{g, m}: D.membership(xs, g, m, True{}, True{}, True{})
    case T.RemoveMember{g, m}: D.membership(xs, g, m, False{}, True{}, True{})
    case T.EnableUser{u}: D.valid_then(F.flag(xs, T.KnownUser{}, u) && F.flag(xs, T.SyncedUser{}, u), T.Permit{})
    case T.DisableUser{u}: D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))
    case T.DeleteUser{u}: D.valid_then(F.flag(xs, T.SyncedUser{}, u), D.removal(xs, u))
    # R95-97: provisioning takes a never-used id; conversion takes a local non-admin.
    case T.ProvisionUser{u, active}: D.valid_then(Nat.is_gt(u, 0n) && Bool.not(F.flag(xs, T.KnownUser{}, u) || F.flag(xs, T.UserDeleted{}, u)), T.Permit{})
    case T.ConvertUser{u}: D.valid_then(F.flag(xs, T.KnownUser{}, u) && Bool.not(F.flag(xs, T.SyncedUser{}, u)), D.require(Bool.not(F.flag(xs, T.Admin{}, u))))
    case other: T.Reject{T.Forbidden{}}
