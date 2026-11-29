import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../laws/support.bend as S
import ../laws/sync-identity.bend as Identity
import ./logic.bend as L
import ./outcomes.bend as O
import ./decisions.bend as Dec
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./has.bend as H
import ./proj.bend as P
import ./gm-law.bend as GM

def conversion_reject(k: Bool, sy: Bool, adm: Bool, bad: {Bool.not(k && Bool.not(sy || adm)) == True{} : Bool}) -> {O.rej(D.valid_then(k && Bool.not(sy), D.require(Bool.not(adm)))) == True{} : Bool}:
  match k sy adm:
    case True{} False{} False{}:
      L.absurd_ft({O.rej(T.Permit{}) == True{} : Bool}, bad)
    case True{} False{} True{}:
      {==}
    case True{} True{} _:
      {==}
    case False{} _ _:
      {==}

def provision_reject(+s: T.State, +at: Nat, +u: Nat, +active: Bool) -> {S.implies(Bool.not(Identity.unused_user(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)))) == True{} : Bool}:
  L.imp_not(Bool.not(Identity.unused_user(R.snapshot(s), u)), S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)), h => O.rejected(s, T.Sync{}, T.ProvisionUser{u, active}, at, Dec.vt_off(Identity.unused_user(R.snapshot(s), u), T.Permit{}, L.not_true(Identity.unused_user(R.snapshot(s), u), h))))

def convert_reject(+s: T.State, +at: Nat, +u: Nat) -> {S.implies(Bool.not(Identity.convertible(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)))) == True{} : Bool}:
  L.imp_not(Bool.not(Identity.convertible(R.snapshot(s), u)), S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)), h => O.rejected(s, T.Sync{}, T.ConvertUser{u}, at, conversion_reject(F.flag(R.snapshot(s), T.KnownUser{}, u), F.flag(R.snapshot(s), T.SyncedUser{}, u), F.flag(R.snapshot(s), T.Admin{}, u), h)))

def other_actor(+s: T.State, +at: Nat, +u: Nat, +active: Bool, actor: T.Actor) -> {S.implies(Bool.not(Identity.is_sync(actor)), Bool.not(S.succeeds(K.apply(s, actor, T.ProvisionUser{u, active}, at))) && Bool.not(S.succeeds(K.apply(s, actor, T.ConvertUser{u}, at)))) == True{} : Bool}:
  match actor:
    case T.Sync{}:
      {==}
    case T.SignIn{}:
      {==}
    case T.Person{+v}:
      O.and_true(Bool.not(S.succeeds(K.apply(s, T.Person{v}, T.ProvisionUser{u, active}, at))), Bool.not(S.succeeds(K.apply(s, T.Person{v}, T.ConvertUser{u}, at))), L.not_false(S.succeeds(K.apply(s, T.Person{v}, T.ProvisionUser{u, active}, at)), O.rejected(s, T.Person{v}, T.ProvisionUser{u, active}, at, Dec.gate(Sub.active(R.snapshot(s), v), C.person_decision(R.snapshot(s), v, T.ProvisionUser{u, active}, at), T.Forbidden{}, {==}))), L.not_false(S.succeeds(K.apply(s, T.Person{v}, T.ConvertUser{u}, at)), O.rejected(s, T.Person{v}, T.ConvertUser{u}, at, Dec.gate(Sub.active(R.snapshot(s), v), C.person_decision(R.snapshot(s), v, T.ConvertUser{u}, at), T.Forbidden{}, {==}))))
    case T.Token{+a}:
      O.and_true(Bool.not(S.succeeds(K.apply(s, T.Token{a}, T.ProvisionUser{u, active}, at))), Bool.not(S.succeeds(K.apply(s, T.Token{a}, T.ConvertUser{u}, at))), L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.ProvisionUser{u, active}, at)), O.rejected(s, T.Token{a}, T.ProvisionUser{u, active}, at, Dec.gate(F.exists(Sub.actor_owner(R.snapshot(s), T.Token{a})), C.token_decision(R.snapshot(s), a, T.ProvisionUser{u, active}, at), T.Forbidden{}, {==}))), L.not_false(S.succeeds(K.apply(s, T.Token{a}, T.ConvertUser{u}, at)), O.rejected(s, T.Token{a}, T.ConvertUser{u}, at, Dec.gate(F.exists(Sub.actor_owner(R.snapshot(s), T.Token{a})), C.token_decision(R.snapshot(s), a, T.ConvertUser{u}, at), T.Forbidden{}, {==}))))

def Identity.sync_identity_commands_refuse_invalid_requests(s, valid, at, u, active, actor):
  O.and_true(S.implies(Bool.not(Identity.unused_user(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)))) && S.implies(Bool.not(Identity.convertible(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)))), S.implies(Bool.not(Identity.is_sync(actor)), Bool.not(S.succeeds(K.apply(s, actor, T.ProvisionUser{u, active}, at))) && Bool.not(S.succeeds(K.apply(s, actor, T.ConvertUser{u}, at)))), O.and_true(S.implies(Bool.not(Identity.unused_user(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ProvisionUser{u, active}, at)))), S.implies(Bool.not(Identity.convertible(R.snapshot(s), u)), Bool.not(S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)))), provision_reject(s, at, u, active), convert_reject(s, at, u)), other_actor(s, at, u, active, actor))

def conversion_permit(k: Bool, sy: Bool, adm: Bool, good: {k && Bool.not(sy || adm) == True{} : Bool}) -> {D.valid_then(k && Bool.not(sy), D.require(Bool.not(adm))) == T.Permit{} : T.Decision}:
  match k sy adm:
    case True{} False{} False{}:
      {==}
    case True{} False{} True{}:
      L.absurd_ft({T.Reject{T.Forbidden{}} == T.Permit{} : T.Decision}, good)
    case True{} True{} _:
      L.absurd_ft({D.valid_then(True{} && Bool.not(True{}), D.require(Bool.not(adm))) == T.Permit{} : T.Decision}, good)
    case False{} _ _:
      L.absurd_ft({D.valid_then(False{} && Bool.not(sy), D.require(Bool.not(adm))) == T.Permit{} : T.Decision}, good)

def conversion_marker_self(+u: Nat) -> {Identity.conversion_fact(T.Fact{T.SyncedUser{}, u, 0n, 0n}, u) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {((_ && True{}) && True{}) && True{} == True{} : Bool}
  {==}

def conversion_marker_equal(+fact: T.Fact, +u: Nat, eq: {F.fact_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == True{} : Bool}) -> {Identity.conversion_fact(fact, u) == True{} : Bool}:
  %Equal.sym(T.Fact, fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}, FL.fact_eq_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}, eq)) : {Identity.conversion_fact(_, u) == True{} : Bool}
  conversion_marker_self(u)

def conversion_nonmatch(+fact: T.Fact, +u: Nat, +no: {Identity.conversion_fact(fact, u) == False{} : Bool}) -> {F.fact_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}:
  P.bcase(F.fact_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}), {F.fact_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}, yes => L.clash({F.fact_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}) == False{} : Bool}, Identity.conversion_fact(fact, u), conversion_marker_equal(fact, u, yes), no), noeq => noeq)

def conversion_frame(+xs: List<&2, T.Fact>, +u: Nat, +fact: T.Fact) -> {S.implies(Bool.not(Identity.conversion_fact(fact, u)), S.bool_same(F.has(F.put(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), fact), F.has(xs, fact))) == True{} : Bool}:
  L.impl_intro(Bool.not(Identity.conversion_fact(fact, u)), S.bool_same(F.has(F.put(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), fact), F.has(xs, fact)), +h => GM.bs_eq(F.has(F.put(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}), fact), F.has(xs, fact), H.has_put_other(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n}, fact, Equal.trans(Bool, F.fact_eq(T.Fact{T.SyncedUser{}, u, 0n, 0n}, fact), F.fact_eq(fact, T.Fact{T.SyncedUser{}, u, 0n, 0n}), False{}, FL.fact_eq_sym(T.Fact{T.SyncedUser{}, u, 0n, 0n}, fact), conversion_nonmatch(fact, u, L.not_true(Identity.conversion_fact(fact, u), h))), conversion_nonmatch(fact, u, L.not_true(Identity.conversion_fact(fact, u), h)))))

def Identity.sync_conversion_keeps_the_account(s, valid, at, u, fact, local):
  O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)) && F.flag(R.snapshot(T.Event{s, T.Sync{}, T.ConvertUser{u}, at}), T.SyncedUser{}, u), S.implies(Bool.not(Identity.conversion_fact(fact, u)), S.bool_same(F.has(R.snapshot(T.Event{s, T.Sync{}, T.ConvertUser{u}, at}), fact), F.has(R.snapshot(s), fact))), O.and_true(S.succeeds(K.apply(s, T.Sync{}, T.ConvertUser{u}, at)), F.flag(R.snapshot(T.Event{s, T.Sync{}, T.ConvertUser{u}, at}), T.SyncedUser{}, u), O.succeeds_of(s, T.Sync{}, T.ConvertUser{u}, at, O.accepted(s, T.Sync{}, T.ConvertUser{u}, at, conversion_permit(F.flag(R.snapshot(s), T.KnownUser{}, u), F.flag(R.snapshot(s), T.SyncedUser{}, u), F.flag(R.snapshot(s), T.Admin{}, u), local))), H.put_self(R.snapshot(s), T.Fact{T.SyncedUser{}, u, 0n, 0n})), conversion_frame(R.snapshot(s), u, fact))
