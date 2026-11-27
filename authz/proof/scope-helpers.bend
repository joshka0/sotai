import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/lifecycle.bend as Life
import ../laws/support.bend as S
import ../laws/actor-scope.bend as Scope
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec

def vadd(fl: Bool, mv: Bool, sn: Bool, e: {fl && sn == False{} : Bool}) -> {fl && mv && (False{} || sn) == False{} : Bool}:
  match fl mv sn:
    case True{} True{} True{}:
      L.absurd({True{} == False{} : Bool}, e)
    case True{} True{} False{}:
      {==}
    case True{} False{} _:
      {==}
    case False{} _ _:
      {==}

def add_v(+xs: List<&2, T.Fact>, +g: Nat, who: T.Subject, e: {F.flag(xs, T.SyncedGroup{}, g) && Scope.nested_member_allowed(xs, who) == False{} : Bool}) -> {O.rej(D.membership(xs, g, who, True{}, True{}, True{})) == True{} : Bool}:
  match who:
    case T.User{+u}:
      Dec.m_v(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(xs, T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.LocalGroup{}, g)) && F.flag(xs, T.KnownUser{}, u) && (Bool.not(True{} && True{}) || F.flag(xs, T.SyncedUser{}, u)), True{} && D.member_cycle(xs, g, T.User{u}), vadd(F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.SyncedUser{}, u), e))
    case T.Group{+h}:
      Dec.m_v(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(xs, T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.LocalGroup{}, g)) && Sub.group_exists(xs, h) && (Bool.not(True{} && True{}) || F.flag(xs, T.SyncedGroup{}, h)), True{} && D.member_cycle(xs, g, T.Group{h}), vadd(F.flag(xs, T.SyncedGroup{}, g), Sub.group_exists(xs, h), F.flag(xs, T.SyncedGroup{}, h), e))
    case T.Agent{+a}:
      Dec.m_v(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(xs, T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.LocalGroup{}, g)) && False{} && (Bool.not(True{} && True{}) || True{}), True{} && D.member_cycle(xs, g, T.Agent{a}), vadd(F.flag(xs, T.SyncedGroup{}, g), False{}, True{}, e))
    case T.Anonymous{}:
      Dec.m_v(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(xs, T.SyncedGroup{}, g), Bool.pick(Bool, True{}, F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.LocalGroup{}, g)) && False{} && (Bool.not(True{} && True{}) || True{}), True{} && D.member_cycle(xs, g, T.Anonymous{}), vadd(F.flag(xs, T.SyncedGroup{}, g), False{}, True{}, e))

def rem_v(+xs: List<&2, T.Fact>, +g: Nat, +who: T.Subject, e: {F.flag(xs, T.SyncedGroup{}, g) == False{} : Bool}) -> {O.rej(D.membership(xs, g, who, False{}, True{}, True{})) == True{} : Bool}:
  Dec.m_v(True{}, Nat.is_eq(g, 0n), Bool.not(True{}) && F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.SyncedGroup{}, g) && D.member_valid(xs, who) && (Bool.not(True{} && False{}) || D.sync_nested_member(xs, who)), False{} && D.member_cycle(xs, g, who), L.and_false_l(F.flag(xs, T.SyncedGroup{}, g) && D.member_valid(xs, who), Bool.not(True{} && False{}) || D.sync_nested_member(xs, who), L.and_false_l(F.flag(xs, T.SyncedGroup{}, g), D.member_valid(xs, who), e)))

def setm(gp: Bool, fl: Bool, -mv: Bool, na: Bool, e: {fl && na == False{} : Bool}, link: {na == False{} : Bool} -> {mv == False{} : Bool}) -> {gp && fl && mv == False{} : Bool}:
  match gp fl na:
    case False{} _ _:
      {==}
    case True{} False{} _:
      {==}
    case True{} True{} True{}:
      L.absurd({True{} && True{} && mv == False{} : Bool}, e)
    case True{} True{} False{}:
      link({==})

def mvs(mvh: Bool, n: Bool, +c: Bool, -rmv: Bool, nr: Bool, e: {n && nr == False{} : Bool}, ih: {nr == False{} : Bool} -> {rmv == False{} : Bool}) -> {mvh && n && c && rmv == False{} : Bool}:
  match mvh n nr:
    case False{} _ _:
      {==}
    case True{} False{} _:
      {==}
    case True{} True{} True{}:
      L.absurd({True{} && True{} && c && rmv == False{} : Bool}, e)
    case True{} True{} False{}:
      L.and_false_r(c, rmv, ih({==}))

def mvf(+xs: List<&2, T.Fact>, +g: Nat, ms: List<&2, T.Subject>, e: {Scope.nested_members_allowed(ms, xs) == False{} : Bool}) -> {D.members_valid(xs, g, ms) == False{} : Bool}:
  match ms:
    case Nil{}:
      L.absurd({D.members_valid(xs, g, Nil{}) == False{} : Bool}, e)
    case who <> +rest:
      match who:
        case T.User{+u}:
          mvs(F.flag(xs, T.KnownUser{}, u), F.flag(xs, T.SyncedUser{}, u), Bool.not(D.member_cycle(xs, g, T.User{u})), D.members_valid(xs, g, rest), Scope.nested_members_allowed(rest, xs), e, h => mvf(xs, g, rest, h))
        case T.Group{+h}:
          mvs(Sub.group_exists(xs, h), F.flag(xs, T.SyncedGroup{}, h), Bool.not(D.member_cycle(xs, g, T.Group{h})), D.members_valid(xs, g, rest), Scope.nested_members_allowed(rest, xs), e, k => mvf(xs, g, rest, k))
        case T.Agent{a}:
          {==}
        case T.Anonymous{}:
          {==}

def sync_imp(+s: T.State, +at: Nat, +cmd: T.Command, f: {Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(Replay.snapshot(s), cmd)) == True{} : Bool} -> {O.rej(C.decision(Replay.snapshot(s), T.Sync{}, cmd, at)) == True{} : Bool}) -> {S.implies(Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(Replay.snapshot(s), cmd)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, cmd, at)))) == True{} : Bool}:
  L.imp_not(Bool.not(Scope.sync_allowed(cmd) && Scope.sync_target(Replay.snapshot(s), cmd)), S.succeeds(K.apply(s, T.Sync{}, cmd, at)), h => O.rejected(s, T.Sync{}, cmd, at, f(h)))

def sign_imp(+s: T.State, +at: Nat, +cmd: T.Command, f: {O.rej(C.decision(Replay.snapshot(s), T.SignIn{}, cmd, at)) == True{} : Bool}) -> {S.implies(True{}, Bool.not(S.succeeds(K.apply(s, T.SignIn{}, cmd, at)))) == True{} : Bool}:
  L.not_false(S.succeeds(K.apply(s, T.SignIn{}, cmd, at)), O.rejected(s, T.SignIn{}, cmd, at, f))

