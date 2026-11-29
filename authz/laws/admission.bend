import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as R
import ./support.bend as S
import ./intent-admission.bend as Intent
import ./actor-scope.bend as Scope

# Rules 92 and 96's only provenance-changing command forms, for this exact user id.
def provenance_target(+cmd: T.Command, +u: Nat) -> Bool:
  match cmd:
    case T.FirstSignIn{v, synced, invite}: Nat.is_eq(v, u)
    case T.DeleteUser{v}: Nat.is_eq(v, u)
    case T.ProvisionUser{v, active}: Nat.is_eq(v, u)
    case T.ConvertUser{v}: Nat.is_eq(v, u)
    case other: False{}

# R92/96: only sign-in, provisioning, conversion and deletion of that user change its provenance.
law synced_provenance_is_fixed:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +cmd: T.Command
  for +u: Nat
  for accepted: {S.succeeds(K.apply(s, actor, cmd, at)) == True{} : Bool}
  for unchanged_target: {provenance_target(cmd, u) == False{} : Bool}
  {F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.SyncedUser{}, u) == F.flag(R.snapshot(s), T.SyncedUser{}, u) : Bool}

# R7/33/82/91: each authenticated system actor has a limited command family.
law system_actors_have_limited_scope:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +cmd: T.Command
  for +actor: T.Actor
  {S.implies(Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(R.snapshot(s), cmd)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, cmd, at)))) && S.implies(Bool.not(Scope.sign_in_allowed(cmd)), Bool.not(S.succeeds(K.apply(s, T.SignIn{}, cmd, at)))) && S.implies(Scope.sign_in_allowed(cmd) && Bool.not(Scope.is_sign_in(actor)), Bool.not(S.succeeds(K.apply(s, actor, cmd, at)))) == True{} : Bool}

# R82/83: admission progresses, but grants reflect current inviter authority.
law first_sign_in_applies_only_authorized_invitation_grants:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +synced: Bool
  for +invite: Maybe<&2, T.Invitation>
  for +r: Nat
  for +fact: T.Fact
  {S.implies((Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u))) && Intent.valid_invite(R.snapshot(s), invite), S.succeeds(K.apply(s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at)) && Subjects.active(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), u) && Subjects.member(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), 0n, u) && S.bool_same(F.flag(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.SyncedUser{}, u), synced) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.User{u}, r), Intent.expected_role(R.snapshot(s), invite, r)) && S.implies(Bool.not(Intent.admission_fact(fact, u)), S.bool_same(F.has(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), fact), F.has(R.snapshot(s), fact))) && Bool.not(S.succeeds(K.apply(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at)))) && S.implies(Bool.not((Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u))) && Intent.valid_invite(R.snapshot(s), invite)), Bool.not(S.succeeds(K.apply(s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at)))) == True{} : Bool}
