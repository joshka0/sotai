import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/space-directory.bend as Directory
import ../kernel/views.bend as V
import ./support.bend as S
import ./progress-cases.bend as C

def forbidden(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.Forbidden{}}: True{}
    case other: False{}

def not_found(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.NotFoundReason{}}: True{}
    case other: False{}

def grants_hidden(+out: T.GrantAnswer) -> Bool:
  match out:
    case T.GrantsNotFound{}: True{}
    case other: False{}

def local_group_case() -> Bool:
  +managed = {T.Event{T.Event{C.world(), T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n} : T.State}
  +s = {T.Event{T.Event{managed, T.Person{2n}, T.AddMember{40n, T.User{4n}}, 0n}, T.Person{2n}, T.Grant{1n, T.Group{40n}, 3n}, 0n} : T.State}
  +renamed = {T.Event{s, T.Person{1n}, T.RenameGroup{40n, "Local example"}, 0n} : T.State}
  +deleted = {T.Event{renamed, T.Person{1n}, T.DeleteGroup{40n}, 0n} : T.State}
  K.reachable(deleted) && forbidden(K.apply(s, T.Person{2n}, T.RenameGroup{40n, "Denied"}, 0n)) && forbidden(K.apply(s, T.Person{2n}, T.DeleteGroup{40n}, 0n)) && K.check(s, S.request(4n), T.Edit{}, 3n) && Bool.not(K.check(deleted, S.request(4n), T.Read{}, 3n)) && Bool.not(Subjects.member(R.snapshot(deleted), 40n, 4n))

def repeated_policy_case() -> Bool:
  +repeated = {T.Event{C.restricted(), T.Person{1n}, T.Restrict{2n}, 0n} : T.State}
  +open_repeat = {T.Event{C.world(), T.Person{2n}, T.Unrestrict{2n}, 0n} : T.State}
  K.reachable(repeated) && K.reachable(open_repeat) && S.same_facts(R.snapshot(repeated), R.snapshot(C.restricted())) && S.same_facts(R.snapshot(open_repeat), R.snapshot(C.world())) && Nat.is_eq(F.grant_value(R.snapshot(repeated), T.User{1n}, 2n), 0n) && Nat.is_eq(F.number(F.field(R.snapshot(repeated), T.RestrictGrant{}, 2n)), 2n)

def agent_control_case() -> Bool:
  +managed = {T.Event{T.Event{T.Event{C.world(), T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n}, T.Person{1n}, T.GrantCreator{T.User{2n}}, 0n} : T.State}
  +agents = {T.Event{T.Event{managed, T.Person{2n}, T.CreateAgent{1n, None{}}, 0n}, T.Person{2n}, T.CreateAgent{3n, Some{[1n]}}, 0n} : T.State}
  +s = {T.Event{agents, T.Person{2n}, T.Grant{1n, T.Agent{4n}, 3n}, 0n} : T.State}
  K.reachable(s) && S.succeeds(K.apply(s, T.Token{1n}, T.CreateSpace{}, 0n)) && S.succeeds(K.apply(s, T.Token{1n}, T.AddMember{40n, T.User{4n}}, 0n)) && forbidden(K.apply(s, T.Token{3n}, T.CreateSpace{}, 0n)) && forbidden(K.apply(s, T.Token{3n}, T.AddMember{40n, T.User{4n}}, 0n)) && forbidden(K.apply(s, T.Token{4n}, T.CreateSpace{}, 0n)) && forbidden(K.apply(s, T.Token{4n}, T.AddMember{40n, T.User{4n}}, 0n)) && forbidden(K.apply(s, T.Token{4n}, T.RemoveMember{40n, T.User{4n}}, 0n))

# R105/109: the admin reads restricted content, but folder grants and deletes still need manager.
def admin_visibility_case() -> Bool:
  +s = {T.Event{C.restricted(), T.Person{1n}, T.Revoke{1n, T.User{1n}}, 0n} : T.State}
  K.reachable(s) && V.listed(Directory.ids(K.space_directory(s, S.request(1n))), 1n) && Bool.not(V.listed(Directory.ids(K.space_directory(s, S.request(4n))), 1n)) && Bool.not(V.listed(Directory.ids(K.space_directory(s, S.request(1n))), 2n)) && Directory.manager_present(K.space_directory(s, S.request(1n)), 1n, T.Fact{T.GrantUser{}, 1n, 2n, 4n}) && K.check(s, S.request(1n), T.Read{}, 1n) && K.check(s, S.request(1n), T.Read{}, 2n) && Bool.not(K.check(s, S.request(1n), T.Comment{}, 2n)) && forbidden(K.apply(s, T.Person{1n}, T.Grant{2n, T.User{1n}, 4n}, 0n)) && forbidden(K.apply(s, T.Person{1n}, T.Grant{3n, T.User{1n}, 4n}, 0n)) && forbidden(K.apply(s, T.Person{1n}, T.DeleteResource{2n}, 0n)) && Bool.not(grants_hidden(K.list_grants(s, S.request(1n), 2n))) && grants_hidden(K.list_grants(s, S.request(4n), 2n)) && S.succeeds(K.apply(s, T.Person{1n}, T.Grant{1n, T.User{1n}, 4n}, 0n)) && S.succeeds(K.apply(s, T.Person{1n}, T.DeleteResource{1n}, 0n)) && Bool.not(V.listed(Directory.ids(K.space_directory(T.Event{s, T.Person{1n}, T.DeleteResource{1n}, 0n}, S.request(1n))), 1n))

def main() -> Bool:
  local_group_case() && repeated_policy_case() && agent_control_case() && admin_visibility_case()
