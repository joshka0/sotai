import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/admission.bend as Adm
import ../kernel/reachability.bend as RC
import ../laws/support.bend as S
import ../laws/intent-admission.bend as IA
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./inv-rank.bend as IR
import ./inv-rank-step.bend as IRS
import ./uk-lib.bend as UL
import ./uk-reach.bend as UKR
import ./fs-base.bend as FB
import ./fs-frame.bend as FR1
import ./fs-frame3.bend as FR3
import ./fs-parts.bend as FP
import ./fs-gvy.bend as FG

def pp(kc: Bool, e: {kc == True{} : Bool}) -> {Bool.pick(T.Decision, kc, T.Permit{}, T.Reject{T.Invalid{}}) == T.Permit{} : T.Decision}:
  match kc:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({T.Reject{T.Invalid{}} == T.Permit{} : T.Decision}, e)

def rjx(kc: Bool, e: {kc == False{} : Bool}) -> {Ox.rej(Bool.pick(T.Decision, kc, T.Permit{}, T.Reject{T.Invalid{}})) == True{} : Bool}:
  match kc:
    case True{}:
      L.absurd({Ox.rej(T.Permit{}) == True{} : Bool}, e)
    case False{}:
      {==}

def kp_eq(+s: T.State, +u: Nat, +invite: Maybe<&2, T.Invitation>) -> {Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u)) && Adm.invitation_valid(R.snapshot(s), invite) == (Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u))) && IA.valid_invite(R.snapshot(s), invite) : Bool}:
  %Equal.sym(Bool, Adm.invitation_valid(R.snapshot(s), invite), IA.valid_invite(R.snapshot(s), invite), FB.iv_eq(R.snapshot(s), invite)) : {Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u)) && _ == (Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(s), T.KnownUser{}, u) || F.flag(R.snapshot(s), T.UserDeleted{}, u))) && IA.valid_invite(R.snapshot(s), invite) : Bool}
  {==}

def kcf(+s: T.State, +at: Nat, +u: Nat, +synced: Bool, +invite: Maybe<&2, T.Invitation>, gu: {Nat.is_gt(u, 0n) == True{} : Bool}) -> {Nat.is_gt(u, 0n) && Bool.not(F.flag(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.KnownUser{}, u) || F.flag(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.UserDeleted{}, u)) && Adm.invitation_valid(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), invite) == False{} : Bool}:
  %Equal.sym(Bool, F.flag(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.KnownUser{}, u), True{}, FG.ku_y(synced, R.snapshot(s), u, invite)) : {Nat.is_gt(u, 0n) && Bool.not(_ || F.flag(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.UserDeleted{}, u)) && Adm.invitation_valid(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), invite) == False{} : Bool}
  %Equal.sym(Bool, Nat.is_gt(u, 0n), True{}, gu) : {_ && Bool.not(True{} || F.flag(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.UserDeleted{}, u)) && Adm.invitation_valid(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), invite) == False{} : Bool}
  {==}

def frp(fact: T.Fact, +s: T.State, +u: Nat, +synced: Bool, +invite: Maybe<&2, T.Invitation>, +at: Nat, +ukx: {UL.UK(R.snapshot(s)) == True{} : Bool}, +nk: {F.flag(R.snapshot(s), T.KnownUser{}, u) == False{} : Bool}) -> {S.implies(Bool.not(IA.admission_fact(fact, u)), S.bool_same(F.has(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), fact), F.has(R.snapshot(s), fact))) == True{} : Bool}:
  match fact:
    case T.Fact{+fa, +fb, +fc, +fd}:
      L.impl_intro(Bool.not(IA.admission_fact(T.Fact{fa, fb, fc, fd}, u)), S.bool_same(F.has(R.snapshot(T.Event{s, T.SignIn{}, T.FirstSignIn{u, synced, invite}, at}), T.Fact{fa, fb, fc, fd}), F.has(R.snapshot(s), T.Fact{fa, fb, fc, fd})), h => FR3.fm(F.same_relation(fa, T.RestrictGrant{}) && Nat.is_eq(fc, u), R.snapshot(s), u, synced, invite, fa, fb, fc, fd, {==}, ukx, nk, L.not_true(IA.admission_fact(T.Fact{fa, fb, fc, fd}, u), h)))
