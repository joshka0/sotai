import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ./progress-cases.bend as C
import ./round6-cases.bend as R6
import ./support.bend as S

def has_group(+groups: List<&2, T.AdminGroupState>, +g: Nat) -> Bool:
  match groups:
    case Nil{}: False{}
    case T.AdminGroupState{id, member, manager} <> rest: (Nat.is_eq(id, g) && member) || has_group(rest, g)

def has_change(+entries: List<&2, T.AdminMembershipEntry>, +admin: Nat, +group: Nat, +member: Bool, +manager: Bool) -> Bool:
  match entries:
    case Nil{}: False{}
    case T.AdminGroupChanged{u, g, oldmember, newmember, oldmanager, newmanager, actor} <> rest:
      (Nat.is_eq(u, admin) && Nat.is_eq(g, group) && S.bool_same(member, newmember) && S.bool_same(manager, newmanager)) || has_change(rest, admin, group, member, manager)
    case other <> rest: has_change(rest, admin, group, member, manager)

def promotion_has_group(+entries: List<&2, T.AdminMembershipEntry>, +u: Nat, +g: Nat) -> Bool:
  match entries:
    case Nil{}: False{}
    case T.AdminPromoted{admin, groups, actor} <> rest: (Nat.is_eq(admin, u) && has_group(groups, g)) || promotion_has_group(rest, u, g)
    case other <> rest: promotion_has_group(rest, u, g)

def one_empty_promotion(+entries: List<&2, T.AdminMembershipEntry>) -> Bool:
  match entries:
    case T.AdminPromoted{u, Nil{}, T.Person{actor}} <> Nil{}:
      Nat.is_eq(u, 5n) && Nat.is_eq(actor, 1n)
    case other: False{}

def local() -> T.State: R6.local_group()
def joined() -> T.State: T.Event{local(), T.Person{2n}, T.AddMember{40n, T.User{1n}}, 0n}

def manager_adds_admin_log_case() -> Bool:
  K.reachable(joined()) && has_change(K.admin_membership_audit(joined(), S.request(2n)), 1n, 40n, True{}, False{}) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(joined(), S.request(2n))), 1n)

def appointment_log_case() -> Bool:
  +s = {T.Event{local(), T.Person{1n}, T.AppointManager{40n, 1n}, 0n} : T.State}
  +after = {T.Event{s, T.Person{1n}, T.RemoveManager{40n, 1n}, 0n} : T.State}
  K.reachable(after) && has_change(K.admin_membership_audit(s, S.request(2n)), 1n, 40n, False{}, True{}) && has_change(K.admin_membership_audit(after, S.request(2n)), 1n, 40n, False{}, False{}) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(after, S.request(2n))), 2n)

# These sync histories use an admin authenticated through Entra (R90).
def entra_admin(+state: T.State) -> T.State:
  match state:
    case T.Genesis{admin, users, seed}: T.Genesis{admin, users, T.Fact{T.SyncedUser{}, 1n, 0n, 0n} <> seed}
    case T.Event{before, actor, cmd, now}: T.Event{entra_admin(before), actor, cmd, now}

def sync_membership_log_case() -> Bool:
  +s = {T.Event{entra_admin(C.world()), T.Sync{}, T.SetMembers{50n, [T.User{1n}]}, 0n} : T.State}
  +after = {T.Event{s, T.Sync{}, T.SetMembers{50n, []}, 0n} : T.State}
  K.reachable(after) && has_change(K.admin_membership_audit(s, S.request(2n)), 1n, 50n, True{}, False{}) && has_change(K.admin_membership_audit(after, S.request(2n)), 1n, 50n, False{}, False{}) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(after, S.request(2n))), 2n)

def nested_membership_log_case() -> Bool:
  +s = {T.Event{T.Event{joined(), T.Person{1n}, T.CreateGroup{41n, False{}}, 0n}, T.Person{1n}, T.AppointManager{41n, 2n}, 0n} : T.State}
  +after = {T.Event{s, T.Person{2n}, T.AddMember{41n, T.Group{40n}}, 0n} : T.State}
  K.reachable(after) && has_change(K.admin_membership_audit(after, S.request(2n)), 1n, 41n, True{}, False{}) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(after, S.request(2n))), 2n)

def empty_disabled_promotion_case() -> Bool:
  +s = {T.Event{C.initial(), T.Person{1n}, T.AddAdmin{5n}, 0n} : T.State}
  K.reachable(s) && one_empty_promotion(K.admin_membership_audit(s, S.request(1n)))

def promotion_snapshot_case() -> Bool:
  +s = {T.Event{local(), T.Person{2n}, T.AddMember{40n, T.User{4n}}, 0n} : T.State}
  +after = {T.Event{s, T.Person{1n}, T.AddAdmin{4n}, 0n} : T.State}
  K.reachable(after) && promotion_has_group(K.admin_membership_audit(after, S.request(2n)), 4n, 0n) && promotion_has_group(K.admin_membership_audit(after, S.request(2n)), 4n, 40n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(after, S.request(2n))), 1n)

def disabled_admin_membership_case() -> Bool:
  +s = {T.Event{T.Event{C.world(), T.Person{1n}, T.AddAdmin{4n}, 0n}, T.Person{1n}, T.DisableUser{4n}, 0n} : T.State}
  +after = {T.Event{s, T.Sync{}, T.AddMember{50n, T.User{4n}}, 0n} : T.State}
  K.reachable(after) && has_change(K.admin_membership_audit(after, S.request(2n)), 4n, 50n, True{}, False{})

# REVIEW-6 mn2: self-appointment, demotion, join, restoration, later grant.
def appointed_restoration_case() -> Bool:
  +s = {T.Event{T.Event{T.Event{T.Event{T.Event{C.world(), T.Person{2n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{1n}, T.AddAdmin{4n}, 0n}, T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 1n}, 0n}, T.Person{4n}, T.RemoveAdmin{1n}, 0n} : T.State}
  +after = {T.Event{T.Event{T.Event{s, T.Person{1n}, T.AddMember{40n, T.User{1n}}, 0n}, T.Person{4n}, T.AddAdmin{1n}, 0n}, T.Person{2n}, T.Grant{1n, T.Group{40n}, 1n}, 0n} : T.State}
  K.reachable(after) && K.check(after, S.request(1n), T.Read{}, 3n) && promotion_has_group(K.admin_membership_audit(after, S.request(2n)), 1n, 40n)

def admin_log_readers_case() -> Bool:
  Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(joined(), S.request(1n))), 1n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(joined(), S.request(3n))), 0n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(joined(), T.Request{T.Agent{1n}, 0n, None{}})), 0n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(joined(), S.anon())), 0n)

# REVIEW-6 mn1: ordinary content creation adds no entry to either log.
def content_creation_has_no_membership_audit_case() -> Bool:
  +s = R6.late_grant()
  +after = {T.Event{T.Event{s, T.Person{3n}, T.CreatePage{2n}, 0n}, T.Person{3n}, T.CreateFolder{1n}, 0n} : T.State}
  K.reachable(after) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(after, S.request(2n))), List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(s, S.request(2n)))) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(after, S.request(2n), 1n)), 2n)

# REVIEW-7: inspect every user identity in the public entry payload.
def actor_names(+actor: T.Actor, +u: Nat) -> Bool:
  match actor:
    case T.Person{v}: Nat.is_eq(u, v)
    case other: False{}

def entries_name(+entries: List<&2, T.AdminMembershipEntry>, +u: Nat) -> Bool:
  match entries:
    case Nil{}: False{}
    case T.AdminGroupChanged{admin, g, was_member, member, was_manager, manager, actor} <> rest:
      Nat.is_eq(u, admin) || actor_names(actor, u) || entries_name(rest, u)
    case T.AdminPromoted{admin, groups, actor} <> rest:
      Nat.is_eq(u, admin) || actor_names(actor, u) || entries_name(rest, u)

def synced_admin_change(+entries: List<&2, T.AdminMembershipEntry>) -> Bool:
  match entries:
    case T.AdminGroupChanged{1n, 50n, False{}, True{}, False{}, False{}, T.Sync{}} <> Nil{}: True{}
    case other: False{}

def group_details_hidden(+answer: T.GroupAnswer) -> Bool:
  match answer:
    case T.GroupNotFound{}: True{}
    case other: False{}

def removed_member(+entries: List<&2, T.AdminMembershipEntry>, +u: Nat, +g: Nat) -> Bool:
  match entries:
    case Nil{}: False{}
    case T.AdminGroupChanged{admin, group, True{}, False{}, False{}, False{}, T.Person{1n}} <> rest:
      (Nat.is_eq(u, admin) && Nat.is_eq(g, group)) || removed_member(rest, u, g)
    case other <> rest: removed_member(rest, u, g)

def member_list_is_private_case() -> Bool:
  +s = {T.Event{entra_admin(C.world()), T.Sync{}, T.SetMembers{50n, [T.User{1n}, T.User{4n}]}, 0n} : T.State}
  K.reachable(s) && group_details_hidden(K.group_info(s, 2n, 50n)) && synced_admin_change(K.admin_membership_audit(s, S.request(2n))) && Bool.not(entries_name(K.admin_membership_audit(s, S.request(2n)), 4n))

def group_deletion_logs_removal_case() -> Bool:
  +s = {T.Event{joined(), T.Person{1n}, T.DeleteGroup{40n}, 0n} : T.State}
  K.reachable(s) && removed_member(K.admin_membership_audit(s, S.request(2n)), 1n, 40n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(s, S.request(2n))), 2n)

def admin_deletion_logs_removals_case() -> Bool:
  +s = {T.Event{T.Event{T.Event{C.world(), T.Person{1n}, T.AddAdmin{4n}, 0n}, T.Sync{}, T.AddMember{50n, T.User{4n}}, 0n}, T.Person{1n}, T.DeleteUser{4n}, 0n} : T.State}
  K.reachable(s) && removed_member(K.admin_membership_audit(s, S.request(2n)), 4n, 0n) && removed_member(K.admin_membership_audit(s, S.request(2n)), 4n, 50n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(s, S.request(2n))), 4n)

def main() -> Bool:
  manager_adds_admin_log_case() && appointment_log_case() && sync_membership_log_case() && nested_membership_log_case() && empty_disabled_promotion_case() && promotion_snapshot_case() && disabled_admin_membership_case() && appointed_restoration_case() && admin_log_readers_case() && content_creation_has_no_membership_audit_case() && member_list_is_private_case() && group_deletion_logs_removal_case() && admin_deletion_logs_removals_case()
