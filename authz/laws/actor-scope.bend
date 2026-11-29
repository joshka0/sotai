import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F

# Intent allowlists; never call Commands.token_decision or Lifecycle.sync.
def token_allowed(+cmd: T.Command) -> Bool:
  match cmd:
    case T.Grant{r, who, rank}: True{}
    case T.Revoke{r, who}: True{}
    case T.CreateFolder{p}: True{}
    case T.CreatePage{p}: True{}
    case T.CreateLink{r, expiry}: True{}
    case T.RevokeLink{l}: True{}
    case T.DeleteResource{r}: True{}
    case T.MoveResource{r, d}: True{}
    case T.CreateSpace{}: True{}
    case T.AddMember{g, who}: True{}
    case T.RemoveMember{g, who}: True{}
    case other: False{}

def sync_allowed(+cmd: T.Command) -> Bool:
  match cmd:
    case T.CreateGroup{g, synced}: True{}
    case T.RenameGroup{g, name}: True{}
    case T.DeleteGroup{g}: True{}
    case T.SetMembers{g, members}: True{}
    case T.AddMember{g, who}: True{}
    case T.RemoveMember{g, who}: True{}
    case T.EnableUser{u}: True{}
    case T.DisableUser{u}: True{}
    case T.DeleteUser{u}: True{}
    case T.ProvisionUser{u, active}: True{}
    case T.ConvertUser{u}: True{}
    case other: False{}

def sign_in_allowed(+cmd: T.Command) -> Bool:
  match cmd:
    case T.FirstSignIn{u, synced, invite}: True{}
    case other: False{}

def is_sign_in(+actor: T.Actor) -> Bool:
  match actor:
    case T.SignIn{}: True{}
    case other: False{}

# Account, group and batch control commands require an instance-admin person.
def person_admin_only(+cmd: T.Command) -> Bool:
  match cmd:
    case T.CreateGroup{g, synced}: True{}
    case T.RenameGroup{g, name}: True{}
    case T.DeleteGroup{g}: True{}
    case T.AppointManager{g, u}: True{}
    case T.RemoveManager{g, u}: True{}
    case T.EnableUser{u}: True{}
    case T.DisableUser{u}: True{}
    case T.DeleteUser{u}: True{}
    case T.AddAdmin{u}: True{}
    case T.RemoveAdmin{u}: True{}
    case T.GrantCreator{who}: True{}
    case T.RevokeCreator{who}: True{}
    case T.AdminBatch{changes}: True{}
    case other: False{}

def nested_member_allowed(+xs: List<&2, T.Fact>, +who: T.Subject) -> Bool:
  match who:
    case T.User{u}: F.flag(xs, T.SyncedUser{}, u)
    case T.Group{g}: F.flag(xs, T.SyncedGroup{}, g)
    case other: True{}

def nested_members_allowed(+members: List<&2, T.Subject>, +xs: List<&2, T.Fact>) -> Bool:
  match members:
    case Nil{}: True{}
    case who <> rest: nested_member_allowed(xs, who) && nested_members_allowed(rest, xs)

# Creation names a new group or user, and conversion a local user; every other
# sync target must already be synced.
def sync_target(+xs: List<&2, T.Fact>, +cmd: T.Command) -> Bool:
  match cmd:
    case T.CreateGroup{g, synced}: synced
    case T.RenameGroup{g, name}: F.flag(xs, T.SyncedGroup{}, g)
    case T.DeleteGroup{g}: F.flag(xs, T.SyncedGroup{}, g)
    case T.SetMembers{g, members}: F.flag(xs, T.SyncedGroup{}, g) && nested_members_allowed(members, xs)
    case T.AddMember{g, who}: F.flag(xs, T.SyncedGroup{}, g) && nested_member_allowed(xs, who)
    case T.RemoveMember{g, who}: F.flag(xs, T.SyncedGroup{}, g)
    case T.EnableUser{u}: F.flag(xs, T.SyncedUser{}, u)
    case T.DisableUser{u}: F.flag(xs, T.SyncedUser{}, u)
    case T.DeleteUser{u}: F.flag(xs, T.SyncedUser{}, u)
    case T.ProvisionUser{u, active}: True{}
    case T.ConvertUser{u}: Bool.not(F.flag(xs, T.SyncedUser{}, u))
    case other: False{}
