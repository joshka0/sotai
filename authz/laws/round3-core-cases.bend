import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as Directory
import ./support.bend as S
import ./progress-cases.bend as C
import ./round2-cases.bend as R2

def scope_case() -> Bool:
  +s = {T.Event{C.restricted(), T.Person{3n}, T.CreateAgent{1n, None{}}, 0n} : T.State}
  K.reachable(s) && R2.not_found(K.apply(s, T.Person{3n}, T.CreateAgent{1n, Some{[2n]}}, 0n)) && R2.not_found(K.apply(s, T.Person{3n}, T.CreateAgent{1n, Some{[77n]}}, 0n)) && R2.not_found(K.apply(s, T.Person{3n}, T.EditAgent{3n, 1n, Some{[2n]}}, 0n)) && R2.not_found(K.apply(s, T.Person{3n}, T.EditAgent{3n, 1n, Some{[77n]}}, 0n))

def restored(+rank: Nat) -> T.State:
  T.Event{T.Event{T.Event{C.world(), T.Person{2n}, T.Grant{2n, T.User{2n}, rank}, 0n}, T.Person{2n}, T.Restrict{2n}, 0n}, T.Person{2n}, T.Unrestrict{2n}, 0n}

def origin_case() -> Bool:
  +changed = {T.Event{T.Event{C.restricted(), T.Person{2n}, T.Grant{2n, T.User{2n}, 4n}, 0n}, T.Person{2n}, T.Unrestrict{2n}, 0n} : T.State}
  K.reachable(restored(4n)) && K.reachable(restored(3n)) && K.reachable(changed) && Nat.is_eq(F.grant_value(R.snapshot(restored(4n)), T.User{2n}, 2n), 4n) && Nat.is_eq(F.grant_value(R.snapshot(restored(3n)), T.User{2n}, 2n), 3n) && Nat.is_eq(F.grant_value(R.snapshot(changed), T.User{2n}, 2n), 4n)

def no_managers(+entries: List<&2, T.SpaceInfo>) -> Bool:
  match entries:
    case Nil{}: True{}
    case T.SpaceInfo{r, managers} <> rest: Nat.is_eq(List.length(&2, T.Fact, managers), 0n) && no_managers(rest)

def directory_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{2n}, T.Publish{1n}, 0n} : T.State}
  K.reachable(s) && V.listed(Directory.ids(K.space_directory(s, S.anon())), 1n) && no_managers(K.space_directory(s, S.anon())) && Directory.manager_present(K.space_directory(s, S.request(3n)), 1n, T.Fact{T.GrantUser{}, 1n, 2n, 4n})

def deleted_audit_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{1n}, T.DeleteResource{1n}, 0n} : T.State}
  K.reachable(s) && Nat.is_gt(List.length(&2, T.AuditEntry, K.audit(s, S.request(1n), 1n)), 0n) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(C.world(), S.request(4n), 1n)), 0n)

def grants_match(+answer: T.GrantAnswer) -> Bool:
  match answer:
    case T.GrantResults{xs}: F.has(xs, T.Fact{T.GrantUser{}, 1n, 3n, 3n}) && Bool.not(F.has(xs, T.Fact{T.GrantUser{}, 2n, 3n, 3n}))
    case other: False{}

def grant_results_case() -> Bool:
  grants_match(K.list_grants(C.world(), S.request(2n), 1n))

def recheck_case() -> Bool:
  Nat.is_eq(K.recheck(C.world(), T.Request{T.User{3n}, 7n, None{}}, 3n), 3n) && Nat.is_eq(K.recheck(C.shared(), T.Request{T.Anonymous{}, 9n, Some{4n}}, 3n), 1n) && Nat.is_eq(K.recheck(C.shared(), T.Request{T.Anonymous{}, 10n, Some{4n}}, 3n), 0n)

def widening_case() -> Bool:
  +s = {T.Event{T.Event{C.restricted(), T.Person{2n}, T.Grant{2n, T.User{3n}, 3n}, 0n}, T.Person{2n}, T.Grant{1n, T.User{4n}, 1n}, 0n} : T.State}
  K.reachable(s) && Bool.not(S.succeeds(K.apply(s, T.Person{3n}, T.MoveResource{3n, 1n}, 0n))) && S.succeeds(K.apply(s, T.Person{2n}, T.MoveResource{3n, 1n}, 0n))

def agent_link_keeps_access_case() -> Bool:
  K.check(C.shared(), T.Request{T.Agent{1n}, 9n, Some{4n}}, T.Edit{}, 3n) && K.check(C.shared(), T.Request{T.Agent{1n}, 9n, Some{4n}}, T.Read{}, 1n)

def sync_enable_case() -> Bool:
  +s = {T.Event{C.world(), T.Sync{}, T.DisableUser{4n}, 0n} : T.State}
  K.reachable(s) && Bool.not(S.succeeds(K.apply(s, T.Person{1n}, T.EnableUser{4n}, 0n))) && S.succeeds(K.apply(s, T.Sync{}, T.EnableUser{4n}, 0n))

def manager_delete_case() -> Bool:
  S.succeeds(K.apply(C.world(), T.Person{2n}, T.DeleteResource{1n}, 0n))

def delete_user_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{1n}, T.DeleteUser{2n}, 0n} : T.State}
  K.reachable(s) && Nat.is_eq(F.grant_value(R.snapshot(s), T.User{2n}, 1n), 0n) && Bool.not(F.exists(F.field(R.snapshot(s), T.AgentOwner{}, 1n)))

def main() -> Bool:
  scope_case() && origin_case() && directory_case() && deleted_audit_case() && grant_results_case() && recheck_case() && widening_case() && agent_link_keeps_access_case() && sync_enable_case() && manager_delete_case() && delete_user_case()
