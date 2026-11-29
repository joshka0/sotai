import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ./progress-cases.bend as C
import ./support.bend as S

def self_joined() -> T.State:
  +s = {T.Event{T.Event{C.world(), T.Person{2n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{1n}, T.CreateGroup{40n, False{}}, 0n} : T.State}
  T.Event{T.Event{s, T.Person{1n}, T.AppointManager{40n, 1n}, 0n}, T.Person{1n}, T.AddMember{40n, T.User{1n}}, 0n}

def before_late_grant() -> T.State:
  T.Event{T.Event{self_joined(), T.Person{1n}, T.RemoveManager{40n, 1n}, 0n}, T.Person{2n}, T.Grant{1n, T.User{3n}, 4n}, 0n}
def late_grant() -> T.State:
  T.Event{before_late_grant(), T.Person{3n}, T.Grant{1n, T.Group{40n}, 1n}, 0n}

def rejects_all(+cmds: List<&2, T.Command>, +s: T.State, +actor: T.Actor) -> Bool:
  match cmds:
    case Nil{}: True{}
    case cmd <> rest: Bool.not(S.succeeds(K.apply(s, actor, cmd, 0n))) && rejects_all(rest, s, actor)

def local_group() -> T.State:
  T.Event{T.Event{C.world(), T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n}

def non_admin_commands_rejected_case() -> Bool:
  K.reachable(local_group()) && rejects_all([T.AddAdmin{4n}, T.RemoveAdmin{1n}, T.EnableUser{4n}, T.DisableUser{4n}, T.DeleteUser{4n}, T.GrantCreator{T.User{3n}}, T.RevokeCreator{T.Group{0n}}, T.RemoveManager{40n, 2n}], local_group(), T.Person{3n})

def sync_local_targets_rejected_case() -> Bool:
  K.reachable(local_group()) && rejects_all([T.EnableUser{3n}, T.DisableUser{3n}, T.SetMembers{40n, [T.User{3n}]}, T.AddMember{40n, T.User{3n}}, T.RemoveMember{40n, T.User{3n}}, T.RenameGroup{40n, "Local example"}, T.DeleteGroup{40n}, T.CreateGroup{41n, False{}}], local_group(), T.Sync{})

def sign_in_has_no_extra_authority_case() -> Bool:
  +after = {T.Event{local_group(), T.SignIn{}, T.FirstSignIn{6n, False{}, None{}}, 0n} : T.State}
  +xs = R.snapshot(after)
  K.reachable(after) && Bool.not(F.flag(xs, T.Admin{}, 6n) || F.flag(xs, T.CreatorUser{}, 6n) || F.has(xs, T.Fact{T.GroupManager{}, 40n, 6n, 0n}) || F.has(xs, T.Fact{T.MemberUser{}, 40n, 6n, 0n})) && F.has(xs, T.Fact{T.GrantUser{}, 1n, 3n, 3n}) && F.has(xs, T.Fact{T.GroupManager{}, 40n, 2n, 0n})

def main() -> Bool:
  non_admin_commands_rejected_case() && sync_local_targets_rejected_case() && sign_in_has_no_extra_authority_case()
