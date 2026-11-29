import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ./support.bend as S
import ./progress-cases.bend as C
import ./admin-log-cases.bend as Log

def sync_deletes_removable_user_case() -> Bool:
  +s = C.initial()
  +after = {T.Event{s, T.Sync{}, T.DeleteUser{4n}, 7n} : T.State}
  K.reachable(s) && S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{4n}, 7n)) && K.reachable(after) && F.flag(R.snapshot(after), T.UserDeleted{}, 4n) && Bool.not(Subjects.active(R.snapshot(after), 4n))

def sync_deletes_disabled_user_case() -> Bool:
  +local = {T.Event{C.initial(), T.Person{1n}, T.DisableUser{4n}, 0n} : T.State}
  +both = {T.Event{local, T.Sync{}, T.DisableUser{4n}, 0n} : T.State}
  K.reachable(both) && S.succeeds(K.apply(local, T.Sync{}, T.DeleteUser{4n}, 0n)) && S.succeeds(K.apply(both, T.Sync{}, T.DeleteUser{4n}, 0n)) && K.reachable(T.Event{both, T.Sync{}, T.DeleteUser{4n}, 0n})

def sync_rejects_local_user_deletion_case() -> Bool:
  +s = C.initial()
  K.reachable(s) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{3n}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{5n}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.DeleteUser{99n}, 0n))) && S.succeeds(K.apply(s, T.Person{1n}, T.DeleteUser{3n}, 0n))

def last_admin_rejected(+out: T.Outcome) -> Bool:
  match out:
    case T.Rejected{T.LastAdmin{}}: True{}
    case other: False{}

def sync_preserves_last_active_admin_case() -> Bool:
  +s = Log.entra_admin(C.initial())
  +two = {T.Event{s, T.Person{1n}, T.AddAdmin{4n}, 0n} : T.State}
  +disabled = {T.Event{two, T.Person{1n}, T.DisableUser{4n}, 0n} : T.State}
  K.reachable(disabled) && last_admin_rejected(K.apply(s, T.Sync{}, T.DeleteUser{1n}, 0n)) && last_admin_rejected(K.apply(disabled, T.Sync{}, T.DeleteUser{1n}, 0n)) && S.succeeds(K.apply(two, T.Sync{}, T.DeleteUser{1n}, 0n)) && K.reachable(T.Event{two, T.Sync{}, T.DeleteUser{1n}, 0n})

# User 4 has direct/group access, appointments, creator status, admin status,
# an agent with its own grant and a share link. User 1 remains an active admin.
def before_deletion() -> T.State:
  +grouped = {T.Event{T.Event{Log.local(), T.Person{2n}, T.AddMember{40n, T.User{4n}}, 0n}, T.Sync{}, T.AddMember{50n, T.User{4n}}, 0n} : T.State}
  +appointed = {T.Event{T.Event{grouped, T.Person{1n}, T.AppointManager{40n, 4n}, 0n}, T.Person{1n}, T.GrantCreator{T.User{4n}}, 0n} : T.State}
  +granted = {T.Event{T.Event{appointed, T.Person{1n}, T.AddAdmin{4n}, 0n}, T.Person{2n}, T.Grant{1n, T.User{4n}, 3n}, 0n} : T.State}
  +agent = {T.Event{T.Event{granted, T.Person{4n}, T.CreateAgent{3n, Some{[1n]}}, 0n}, T.Person{1n}, T.Grant{3n, T.Agent{3n}, 2n}, 0n} : T.State}
  T.Event{agent, T.Person{4n}, T.CreateLink{2n, None{}}, 0n}

def sync_deletion_effects_match_admin_case() -> Bool:
  +s = before_deletion()
  +after = {T.Event{s, T.Sync{}, T.DeleteUser{4n}, 7n} : T.State}
  +admin = {T.Event{s, T.Person{1n}, T.DeleteUser{4n}, 7n} : T.State}
  K.reachable(s) && K.reachable(after) && K.reachable(admin) && S.same_facts(R.snapshot(after), R.snapshot(admin)) && K.check(s, S.request(4n), T.Edit{}, 3n) && K.check(s, T.Request{T.Agent{3n}, 0n, None{}}, T.Edit{}, 3n) && K.check(s, T.Request{T.Anonymous{}, 0n, Some{4n}}, T.Read{}, 3n) && F.flag(R.snapshot(after), T.UserDeleted{}, 4n) && Bool.not(F.flag(R.snapshot(after), T.KnownUser{}, 4n)) && Bool.not(F.flag(R.snapshot(after), T.SyncedUser{}, 4n)) && Bool.not(F.flag(R.snapshot(after), T.Admin{}, 4n)) && Bool.not(F.flag(R.snapshot(after), T.CreatorUser{}, 4n)) && Nat.is_eq(F.grant_value(R.snapshot(after), T.User{4n}, 1n), 0n) && Bool.not(Subjects.member(R.snapshot(after), 40n, 4n)) && Bool.not(Subjects.member(R.snapshot(after), 50n, 4n)) && Bool.not(F.has(R.snapshot(after), T.Fact{T.GroupManager{}, 40n, 4n, 0n})) && Bool.not(F.exists(F.field(R.snapshot(after), T.AgentOwner{}, 3n))) && F.flag(R.snapshot(after), T.AgentRevoked{}, 3n) && Nat.is_eq(F.grant_value(R.snapshot(after), T.Agent{3n}, 3n), 0n) && Bool.not(K.check(after, S.request(4n), T.Read{}, 3n)) && Bool.not(K.check(after, T.Request{T.Agent{3n}, 0n, None{}}, T.Read{}, 3n)) && Bool.not(K.check(after, T.Request{T.Anonymous{}, 0n, Some{4n}}, T.Read{}, 3n)) && K.check(after, S.request(3n), T.Edit{}, 3n)

def sync_deletion_is_final_case() -> Bool:
  +s = {T.Event{C.initial(), T.Sync{}, T.DeleteUser{4n}, 0n} : T.State}
  +later = {T.Event{s, T.SignIn{}, T.FirstSignIn{6n, True{}, None{}}, 0n} : T.State}
  K.reachable(later) && F.flag(R.snapshot(later), T.UserDeleted{}, 4n) && Bool.not(S.succeeds(K.apply(later, T.Person{1n}, T.EnableUser{4n}, 0n))) && Bool.not(S.succeeds(K.apply(later, T.Sync{}, T.EnableUser{4n}, 0n))) && Bool.not(S.succeeds(K.apply(later, T.SignIn{}, T.FirstSignIn{4n, True{}, None{}}, 0n))) && Bool.not(S.succeeds(K.apply(later, T.SignIn{}, T.FirstSignIn{4n, False{}, None{}}, 0n))) && Bool.not(S.succeeds(K.apply(later, T.Sync{}, T.DeleteUser{4n}, 0n))) && Subjects.active(R.snapshot(later), 6n)

# R92: promotion and sync membership updates never turn local admission into Entra.
def synced_provenance_stays_fixed_case() -> Bool:
  +local = {T.Event{C.initial(), T.SignIn{}, T.FirstSignIn{6n, False{}, None{}}, 0n} : T.State}
  +synced = {T.Event{local, T.SignIn{}, T.FirstSignIn{7n, True{}, None{}}, 0n} : T.State}
  +promoted = {T.Event{synced, T.Person{1n}, T.AddAdmin{6n}, 0n} : T.State}
  +members = {T.Event{promoted, T.Sync{}, T.SetMembers{50n, [T.User{4n}, T.User{7n}]}, 0n} : T.State}
  +deleted = {T.Event{members, T.Sync{}, T.DeleteUser{7n}, 0n} : T.State}
  K.reachable(deleted) && Bool.not(F.flag(R.snapshot(local), T.SyncedUser{}, 6n)) && F.flag(R.snapshot(synced), T.SyncedUser{}, 7n) && Bool.not(F.flag(R.snapshot(promoted), T.SyncedUser{}, 6n)) && Bool.not(F.flag(R.snapshot(members), T.SyncedUser{}, 6n)) && F.flag(R.snapshot(members), T.SyncedUser{}, 7n) && Bool.not(S.succeeds(K.apply(promoted, T.Sync{}, T.DeleteUser{6n}, 0n))) && Bool.not(S.succeeds(K.apply(members, T.Sync{}, T.DeleteUser{6n}, 0n))) && Bool.not(F.flag(R.snapshot(deleted), T.SyncedUser{}, 7n)) && Bool.not(F.flag(R.snapshot(deleted), T.SyncedUser{}, 6n)) && F.flag(R.snapshot(deleted), T.SyncedUser{}, 4n) && Subjects.active(R.snapshot(deleted), 6n)

def main() -> Bool:
  sync_deletes_removable_user_case() && sync_deletes_disabled_user_case() && sync_rejects_local_user_deletion_case() && sync_preserves_last_active_admin_case() && sync_deletion_effects_match_admin_case() && sync_deletion_is_final_case() && synced_provenance_stays_fixed_case()
