import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ./progress-cases.bend as C
import ./support.bend as S
import ./round2-cases.bend as R2

# These closed histories are part of revision_progress, not new law declarations.
def editor_move_case() -> Bool:
  Bool.not(K.check(C.world(), S.request(3n), T.Manage{}, 3n)) && S.succeeds(K.apply(C.world(), T.Person{3n}, T.MoveResource{3n, 1n}, 0n))

def editor_delete_case() -> Bool:
  Bool.not(K.check(C.world(), S.request(3n), T.Manage{}, 2n)) && S.succeeds(K.apply(C.world(), T.Person{3n}, T.DeleteResource{2n}, 0n))

def audit_selection_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{1n}, T.CreateSpace{}, 0n} : T.State}
  K.reachable(s) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(s, S.request(2n), 1n)), List.length(&2, T.AuditEntry, K.audit(C.world(), S.request(2n), 1n))) && Nat.is_eq(List.length(&2, T.AuditEntry, K.agent_audit(s, S.request(2n), 1n)), 0n)

def expiry_fallback_case() -> Bool:
  Nat.is_eq(K.recheck(C.shared(), T.Request{T.User{3n}, 10n, Some{4n}}, 3n), 3n) && Nat.is_eq(K.recheck(C.shared(), T.Request{T.Agent{1n}, 10n, Some{4n}}, 3n), 3n) && Nat.is_eq(K.recheck(C.shared(), T.Request{T.Anonymous{}, 10n, Some{4n}}, 3n), 0n)

def publication_agent_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{2n}, T.Publish{1n}, 0n} : T.State}
  K.reachable(s) && K.check(s, T.Request{T.Agent{2n}, 0n, None{}}, T.Read{}, 1n) && Bool.not(K.check(s, T.Request{T.Agent{2n}, 0n, None{}}, T.Edit{}, 1n))

def agent_privacy_case() -> Bool:
  R2.not_found(K.apply(C.world(), T.Person{3n}, T.EditAgent{1n, 1n, None{}}, 0n)) && R2.not_found(K.apply(C.world(), T.Person{3n}, T.EditAgent{98n, 1n, None{}}, 0n)) && R2.not_found(K.apply(C.world(), T.Person{3n}, T.RevokeAgent{1n}, 0n)) && R2.not_found(K.apply(C.world(), T.Person{3n}, T.RevokeAgent{98n}, 0n))

def agent_only_gain_case() -> Bool:
  +s = {T.Event{C.world(), T.Person{3n}, T.CreatePage{1n}, 0n} : T.State}
  K.reachable(s) && S.succeeds(K.apply(s, T.Person{3n}, T.MoveResource{4n, 2n}, 0n))

def main() -> Bool:
  editor_move_case() && editor_delete_case() && audit_selection_case() && expiry_fallback_case() && publication_agent_case() && agent_privacy_case() && agent_only_gain_case()
