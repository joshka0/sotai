import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./progress-cases.bend as C
import ./admin-log-cases.bend as Log
import ./support.bend as S

def sync_nests_only_synced_groups_case() -> Bool:
  +s = {T.Event{Log.local(), T.Sync{}, T.CreateGroup{51n, True{}}, 0n} : T.State}
  K.reachable(s) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.AddMember{50n, T.Group{40n}}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.AddMember{50n, T.Group{0n}}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{50n, [T.User{4n}, T.Group{40n}]}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{50n, [T.Group{0n}]}, 0n))) && S.succeeds(K.apply(s, T.Sync{}, T.AddMember{50n, T.Group{51n}}, 0n)) && S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{50n, [T.Group{51n}]}, 0n)) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{50n, T.Group{40n}}, 0n))

def before_move() -> T.State:
  +space = {T.Event{T.Event{C.world(), T.Person{1n}, T.GrantCreator{T.User{3n}}, 0n}, T.Person{3n}, T.CreateSpace{}, 0n} : T.State}
  +granted = {T.Event{T.Event{T.Event{space, T.Person{1n}, T.Grant{2n, T.User{1n}, 1n}, 0n}, T.Person{1n}, T.AddAdmin{4n}, 0n}, T.Person{2n}, T.Grant{3n, T.User{4n}, 2n}, 0n} : T.State}
  T.Event{T.Event{granted, T.Person{2n}, T.Grant{3n, T.User{3n}, 3n}, 0n}, T.Person{1n}, T.Revoke{1n, T.User{1n}}, 0n}

def exact_moved_grants(+entries: List<&2, T.AuditEntry>) -> Bool:
  match entries:
    case T.MovedAdminGrants{T.Person{3n}, 2n, grants} <> Nil{}:
      Nat.is_eq(List.length(&2, T.Fact, grants), 2n) && F.has(grants, T.Fact{T.GrantUser{}, 2n, 1n, 1n}) && F.has(grants, T.Fact{T.GrantUser{}, 3n, 4n, 2n})
    case other: False{}

def cross_space_move_audits_admin_grants_case() -> Bool:
  +s = before_move()
  +after = {T.Event{s, T.Person{3n}, T.MoveResource{2n, 4n}, 0n} : T.State}
  +same_space = {T.Event{after, T.Person{3n}, T.MoveResource{3n, 4n}, 0n} : T.State}
  K.reachable(same_space) && Bool.not(K.check(s, S.request(1n), T.Edit{}, 1n)) && K.check(after, S.request(1n), T.Read{}, 3n) && exact_moved_grants(K.audit(after, S.request(3n), 4n)) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(after, S.request(2n), 1n)), List.length(&2, T.AuditEntry, K.audit(s, S.request(2n), 1n))) && exact_moved_grants(K.audit(same_space, S.request(3n), 4n)) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(after, S.request(2n), 4n)), 0n)

def manager_only_group(+groups: List<&2, T.AdminGroupState>) -> Bool:
  match groups:
    case Nil{}: False{}
    case T.AdminGroupState{40n, False{}, True{}} <> rest: True{}
    case other <> rest: manager_only_group(rest)

def promotion_and_removal(+entries: List<&2, T.AdminMembershipEntry>) -> Bool:
  match entries:
    case T.AdminGroupChanged{4n, 40n, False{}, False{}, True{}, False{}, T.Person{1n}} <> T.AdminPromoted{4n, groups, T.Person{1n}} <> Nil{}:
      manager_only_group(groups) && Log.has_group(groups, 0n)
    case other: False{}

def promotion_includes_manager_only_groups_case() -> Bool:
  +s = {T.Event{T.Event{Log.local(), T.Person{1n}, T.AppointManager{40n, 4n}, 0n}, T.Person{1n}, T.AddAdmin{4n}, 0n} : T.State}
  +after = {T.Event{s, T.Person{1n}, T.RemoveManager{40n, 4n}, 0n} : T.State}
  K.reachable(after) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(s, S.request(2n))), 1n) && promotion_and_removal(K.admin_membership_audit(after, S.request(2n)))

# R90: sync user members must have authenticated Entra provenance.
def sync_accepts_only_entra_users_case() -> Bool:
  +s = Log.local()
  K.reachable(s) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.AddMember{50n, T.User{3n}}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{50n, [T.User{3n}]}, 0n))) && Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{50n, [T.User{4n}, T.User{3n}]}, 0n))) && S.succeeds(K.apply(s, T.Sync{}, T.AddMember{50n, T.User{4n}}, 0n)) && S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{50n, [T.User{4n}]}, 0n)) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{50n, T.User{3n}}, 0n)) && S.succeeds(K.apply(s, T.Person{2n}, T.AddMember{40n, T.User{3n}}, 0n))

def main() -> Bool:
  sync_nests_only_synced_groups_case() && cross_space_move_audits_admin_grants_case() && promotion_includes_manager_only_groups_case() && sync_accepts_only_entra_users_case()
