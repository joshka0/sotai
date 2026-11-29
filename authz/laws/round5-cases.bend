import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/replay.bend as R
import ../kernel/facts.bend as F
import ./progress-cases.bend as C
import ./support.bend as S

def private_without_admin() -> T.State:
  T.Event{T.Event{C.world(), T.Person{1n}, T.Revoke{1n, T.User{1n}}, 0n}, T.Person{2n}, T.Revoke{1n, T.User{2n}}, 0n}

def grouped() -> T.State:
  T.Event{T.Event{T.Event{private_without_admin(), T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.Grant{1n, T.Group{40n}, 1n}, 0n}, T.Person{1n}, T.AppointManager{40n, 1n}, 0n}

# R108: the admin's own revoke in private_without_admin is now a fifth space audit entry.
def group_admin_audit_case() -> Bool:
  +s = {T.Event{grouped(), T.Person{1n}, T.AddMember{40n, T.User{1n}}, 0n} : T.State}
  K.reachable(s) && K.check(s, S.request(1n), T.Read{}, 3n) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(T.Event{s, T.Person{1n}, T.Grant{1n, T.User{1n}, 4n}, 0n}, S.request(1n), 1n)), 5n) && Nat.is_eq(List.length(&2, T.AdminMembershipEntry, K.admin_membership_audit(s, S.request(1n))), 2n)

def foreign_agent_revoke_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{2n}, T.Grant{3n, T.Agent{1n}, 1n}, 0n} : T.State}
  +t = {T.Event{s, T.Person{1n}, T.Grant{3n, T.User{3n}, 4n}, 0n} : T.State}
  K.reachable(t) && S.succeeds(K.apply(t, T.Person{3n}, T.Revoke{3n, T.Agent{1n}}, 0n))

def revoked_agent_cleanup_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{2n}, T.Grant{3n, T.Agent{1n}, 1n}, 0n} : T.State}
  +t = {T.Event{s, T.Person{2n}, T.RevokeAgent{1n}, 0n} : T.State}
  K.reachable(t) && Nat.is_eq(F.grant_value(R.snapshot(t), T.Agent{1n}, 3n), 0n)

def actor_scope_case() -> Bool:
  Bool.not(S.succeeds(K.apply(C.world(), T.Token{1n}, T.DeleteUser{4n}, 0n)) || S.succeeds(K.apply(C.world(), T.Sync{}, T.AddAdmin{4n}, 0n)))

def group_creator_case() -> Bool:
  +s = {T.Event{T.Event{T.Event{C.world(), T.Person{1n}, T.CreateGroup{40n, False{}}, 0n}, T.Person{1n}, T.AppointManager{40n, 2n}, 0n}, T.Person{2n}, T.AddMember{40n, T.User{4n}}, 0n} : T.State}
  +t = {T.Event{s, T.Person{1n}, T.GrantCreator{T.Group{40n}}, 0n} : T.State}
  K.reachable(t) && S.succeeds(K.apply(t, T.Person{4n}, T.CreateSpace{}, 0n))

def token_link_revoke_case() -> Bool:
  K.reachable(C.shared()) && S.succeeds(K.apply(C.shared(), T.Token{1n}, T.RevokeLink{4n}, 0n))

def main() -> Bool:
  group_admin_audit_case() && foreign_agent_revoke_case() && revoked_agent_cleanup_case() && actor_scope_case() && group_creator_case() && token_link_revoke_case()
