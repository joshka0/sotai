import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/views.bend as V
import ../kernel/allocation.bend as A
import ./support.bend as S
import ./progress-cases.bend as C
import ./round2-cases.bend as Round2
import ./round3-core-cases.bend as Round3
import ./round4-cases.bend as Round4
import ./round5-cases.bend as Round5
import ./admission-cases.bend as Admission
import ./round6-cases.bend as Round6
import ./round9-cases.bend as Round9
import ./admin-log-cases.bend as AdminLog
import ./sync-user-cases.bend as SyncUser
import ./sync-identity-cases.bend as SyncIdentity
import ./access-matrix-cases.bend as AccessMatrix

# B1: a creator cannot supply an occupied hidden id; both create paths progress.
def allocation_case() -> Bool:
  +s = {T.Event{C.restricted(), T.Person{1n}, T.GrantCreator{T.User{4n}}, 0n} : T.State}
  +t = {T.Event{s, T.Person{4n}, T.CreateSpace{}, 0n} : T.State}
  K.reachable(t) && Bool.not(K.check(s, S.request(4n), T.Read{}, 3n)) && K.check(t, S.request(4n), T.Manage{}, A.next_id(R.snapshot(s))) && S.succeeds(K.apply(C.restricted(), T.Person{3n}, T.CreatePage{1n}, 0n)) && Bool.not(S.succeeds(K.apply(C.restricted(), T.Person{3n}, T.CreatePage{2n}, 0n)))

def admin_removal_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{1n}, T.AddAdmin{2n}, 0n} : T.State}
  +t = {T.Event{s, T.Person{1n}, T.RemoveAdmin{1n}, 0n} : T.State}
  K.reachable(t) && Subjects.admin(R.snapshot(t), 2n) && Bool.not(Subjects.admin(R.snapshot(t), 1n)) && Bool.not(S.succeeds(K.apply(t, T.Person{2n}, T.DisableUser{2n}, 0n)))

def link_revocation_case() -> Bool:
  +s = {T.Event{C.shared(), T.Person{2n}, T.RevokeLink{4n}, 0n} : T.State}
  K.reachable(s) && K.check(C.shared(), T.Request{T.Anonymous{}, 9n, Some{4n}}, T.Read{}, 3n) && Bool.not(K.check(s, T.Request{T.Anonymous{}, 9n, Some{4n}}, T.Read{}, 3n))

def live_preservation_case() -> Bool:
  +sessions = {[T.LiveSession{S.request(3n), 3n, 3n}, T.LiveSession{S.request(2n), 2n, 4n}] : List<&2, T.LiveSession>}
  S.accepted_live_exact(C.world(), T.Person{2n}, T.Grant{3n, T.User{4n}, 1n}, 7n, sessions, K.apply_live(C.world(), T.Person{2n}, T.Grant{3n, T.User{4n}, 1n}, 7n, sessions)) && S.exact_sessions(C.world(), 7n, sessions, K.tick(C.world(), 7n, sessions)) && Nat.is_eq(K.recheck(C.world(), S.request(3n), 3n), 3n)

def expiry_case() -> Bool:
  +q = {T.Request{T.Anonymous{}, 9n, Some{4n}} : T.Request}
  K.reachable(C.shared()) && Nat.is_eq(K.recheck(C.shared(), q, 3n), 1n) && Nat.is_eq(K.recheck(C.shared(), T.Request{T.Anonymous{}, 10n, Some{4n}}, 3n), 0n) && S.exact_sessions(C.shared(), 10n, [T.LiveSession{q, 3n, 1n}], K.tick(C.shared(), 10n, [T.LiveSession{q, 3n, 1n}]))

def unrestrict_case() -> Bool:
  +s = {T.Event{C.restricted(), T.Person{2n}, T.Unrestrict{2n}, 0n} : T.State}
  +t = {T.Event{T.Event{C.restricted(), T.Person{2n}, T.Grant{2n, T.User{2n}, 3n}, 0n}, T.Person{2n}, T.Unrestrict{2n}, 0n} : T.State}
  K.reachable(s) && K.reachable(t) && Nat.is_eq(F.grant_value(R.snapshot(s), T.User{2n}, 2n), 0n) && Nat.is_eq(F.grant_value(R.snapshot(t), T.User{2n}, 2n), 3n)

def own_agent_grant_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{2n}, T.Grant{1n, T.Agent{2n}, 3n}, 0n} : T.State}
  K.reachable(s) && Bool.not(K.check(C.world(), T.Request{T.Agent{2n}, 0n, None{}}, T.Read{}, 1n)) && K.check(s, T.Request{T.Agent{2n}, 0n, None{}}, T.Edit{}, 1n) && Bool.not(K.check(s, T.Request{T.Agent{2n}, 0n, None{}}, T.Manage{}, 1n))

def agent_link_case() -> Bool:
  +s = {T.Event{C.world(), T.Token{1n}, T.CreateLink{2n, None{}}, 0n} : T.State}
  +t = {T.Event{s, T.Person{2n}, T.RevokeAgent{1n}, 0n} : T.State}
  K.reachable(t) && K.check(t, T.Request{T.Anonymous{}, 0n, Some{4n}}, T.Read{}, 3n) && F.exists(F.field(R.snapshot(t), T.LinkCreator{}, 4n)) && Nat.is_eq(F.number(F.field(R.snapshot(t), T.LinkCreator{}, 4n)), 2n) && Bool.not(K.check(t, T.Request{T.Agent{1n}, 0n, None{}}, T.Read{}, 3n))

def move_delete_case() -> Bool:
  +moved = {T.Event{C.world(), T.Person{2n}, T.MoveResource{3n, 1n}, 0n} : T.State}
  +child = {T.Event{moved, T.Person{2n}, T.CreatePage{3n}, 0n} : T.State}
  +deleted = {T.Event{child, T.Person{2n}, T.DeleteResource{3n}, 0n} : T.State}
  K.reachable(deleted) && K.check(child, S.request(3n), T.Edit{}, 4n) && Bool.not(K.check(deleted, S.request(2n), T.Read{}, 3n)) && Bool.not(K.check(deleted, S.request(2n), T.Read{}, 4n)) && Nat.is_eq(A.next_id(R.snapshot(deleted)), 5n)

def sync_delete_case() -> Bool:
  +created = {T.Event{C.world(), T.Sync{}, T.CreateGroup{51n, True{}}, 0n} : T.State}
  +renamed = {T.Event{created, T.Sync{}, T.RenameGroup{51n, "Synced example"}, 0n} : T.State}
  +s = {T.Event{T.Event{renamed, T.Sync{}, T.SetMembers{51n, [T.User{4n}]}, 0n}, T.Person{2n}, T.Grant{1n, T.Group{51n}, 3n}, 0n} : T.State}
  +t = {T.Event{s, T.Sync{}, T.DeleteGroup{51n}, 0n} : T.State}
  K.reachable(t) && K.check(s, S.request(4n), T.Edit{}, 3n) && Bool.not(K.check(t, S.request(4n), T.Read{}, 3n)) && Bool.not(Subjects.group_exists(R.snapshot(t), 51n))

def agent_control_case() -> Bool:
  +s = {T.Event{T.Event{T.Event{C.world(), T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n}, T.Person{1n}, T.GrantCreator{T.User{2n}}, 0n} : T.State}
  +t = {T.Event{T.Event{s, T.Token{1n}, T.AddMember{40n, T.User{4n}}, 0n}, T.Token{1n}, T.CreateSpace{}, 0n} : T.State}
  K.reachable(t) && Subjects.member(R.snapshot(t), 40n, 4n) && K.check(t, S.request(2n), T.Manage{}, 4n) && Bool.not(K.check(t, T.Request{T.Agent{1n}, 0n, None{}}, T.Manage{}, 4n))

def main() -> Bool:
  allocation_case() && admin_removal_case() && link_revocation_case() && live_preservation_case() && expiry_case() && unrestrict_case() && own_agent_grant_case() && agent_link_case() && move_delete_case() && sync_delete_case() && agent_control_case() && Round2.main() && Round3.main() && Round4.main() && Round5.main() && Admission.main() && Round6.main() && AdminLog.main() && Round9.main() && SyncUser.main() && SyncIdentity.main() && AccessMatrix.main()
