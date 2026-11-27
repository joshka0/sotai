import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ./progress-cases.bend as C
import ./support.bend as S

# Write these histories before implementing the sign-in transition.
def invite() -> Maybe<&2, T.Invitation>:
  Some{T.Invitation{1n, [T.InvitationGrant{3n, 3n}, T.InvitationGrant{3n, 1n}]}}
def command() -> T.Command: T.FirstSignIn{6n, True{}, invite()}
def redeemed() -> T.State: T.Event{C.world(), T.SignIn{}, command(), 0n}

def first_sign_in_case() -> Bool:
  K.reachable(redeemed()) && S.succeeds(K.apply(C.world(), T.SignIn{}, command(), 0n)) && Subjects.active(R.snapshot(redeemed()), 6n) && Subjects.member(R.snapshot(redeemed()), 0n, 6n) && F.flag(R.snapshot(redeemed()), T.SyncedUser{}, 6n) && Nat.is_eq(F.grant_value(R.snapshot(redeemed()), T.User{6n}, 3n), 1n) && K.check(redeemed(), S.request(6n), T.Read{}, 3n) && Bool.not(K.check(redeemed(), S.request(6n), T.Edit{}, 3n))

def repeated_sign_in_case() -> Bool:
  K.reachable(redeemed()) && Bool.not(S.succeeds(K.apply(redeemed(), T.SignIn{}, command(), 0n)) || S.succeeds(K.apply(C.world(), T.Person{1n}, command(), 0n)) || S.succeeds(K.apply(C.world(), T.Sync{}, command(), 0n)) || S.succeeds(K.apply(C.world(), T.Token{1n}, command(), 0n)))

def applied_match(+entries: List<&2, T.AuditEntry>) -> Bool:
  match entries:
    case T.AuditEntry{T.Person{inviter}, T.Grant{resource, T.User{user}, rank}} <> T.AuditEntry{T.Person{oldinviter}, T.Grant{oldresource, T.User{olduser}, oldrank}} <> rest:
      Nat.is_eq(inviter, 1n) && Nat.is_eq(oldinviter, 1n) && Nat.is_eq(resource, 3n) && Nat.is_eq(oldresource, 3n) && Nat.is_eq(user, 6n) && Nat.is_eq(olduser, 6n) && Nat.is_eq(rank, 1n) && Nat.is_eq(oldrank, 3n)
    case other: False{}

def invitation_audit_case() -> Bool:
  applied_match(K.audit(redeemed(), S.request(2n), 1n))

def drops_match(+entries: List<&2, T.AuditEntry>) -> Bool:
  match entries:
    case T.InvitationGrantDropped{a, u, r, rank} <> T.InvitationGrantDropped{b, v, target, oldrank} <> rest:
      Nat.is_eq(a, 1n) && Nat.is_eq(b, 1n) && Nat.is_eq(u, 6n) && Nat.is_eq(v, 6n) && Nat.is_eq(r, 3n) && Nat.is_eq(target, 3n) && Nat.is_eq(rank, 1n) && Nat.is_eq(oldrank, 3n)
    case other: False{}

def dropped_invitation_case() -> Bool:
  +prefix = {T.Event{C.world(), T.Person{1n}, T.AddAdmin{2n}, 0n} : T.State}
  +disabled = {T.Event{prefix, T.Person{2n}, T.DisableUser{1n}, 0n} : T.State}
  +after = {T.Event{disabled, T.SignIn{}, command(), 0n} : T.State}
  K.reachable(after) && Subjects.active(R.snapshot(after), 6n) && Nat.is_eq(F.grant_value(R.snapshot(after), T.User{6n}, 3n), 0n) && drops_match(K.audit(after, S.request(2n), 1n))

def demoted_inviter_case() -> Bool:
  +s = {T.Event{T.Event{C.world(), T.Person{1n}, T.AddAdmin{2n}, 0n}, T.Person{2n}, T.RemoveAdmin{1n}, 0n} : T.State}
  +after = {T.Event{s, T.SignIn{}, command(), 0n} : T.State}
  K.reachable(after) && Nat.is_eq(F.grant_value(R.snapshot(after), T.User{6n}, 3n), 1n)

def plain_sign_in_case() -> Bool:
  +cmd = {T.FirstSignIn{6n, False{}, None{}} : T.Command}
  +after = {T.Event{C.world(), T.SignIn{}, cmd, 0n} : T.State}
  K.reachable(after) && Subjects.active(R.snapshot(after), 6n) && Subjects.member(R.snapshot(after), 0n, 6n) && Bool.not(K.check(after, S.request(6n), T.Read{}, 3n)) && Nat.is_eq(List.length(&2, T.AuditEntry, K.audit(after, S.request(2n), 1n)), List.length(&2, T.AuditEntry, K.audit(C.world(), S.request(2n), 1n)))

def main() -> Bool:
  first_sign_in_case() && repeated_sign_in_case() && invitation_audit_case() && dropped_invitation_case() && demoted_inviter_case() && plain_sign_in_case()
