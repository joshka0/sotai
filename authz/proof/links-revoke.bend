import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ../laws/intent-predicates.bend as P
import ../laws/anonymous-links.bend as Links
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O

def rl_shape(A: Bool, EX: Bool, OT: Bool, CM: Bool, ea: {A == True{} : Bool}, ex: {EX == True{} : Bool}, eo: {OT || CM == True{} : Bool}) -> {Bool.pick(T.Decision, A, D.valid_then(EX, D.require(OT || CM)), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}:
  match A EX OT CM:
    case True{} True{} True{} _:
      {==}
    case True{} True{} False{} True{}:
      {==}
    case True{} True{} False{} False{}:
      L.absurd_ft({Bool.pick(T.Decision, True{}, D.valid_then(True{}, D.require(False{} || False{})), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}, eo)
    case True{} False{} _ _:
      L.absurd_ft({Bool.pick(T.Decision, True{}, D.valid_then(False{}, D.require(OT || CM)), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}, ex)
    case False{} _ _ _:
      L.absurd_ft({Bool.pick(T.Decision, False{}, D.valid_then(EX, D.require(OT || CM)), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}, ea)

def oe_eq(-xs: List<&2, T.Fact>, -u: Nat, -c: Nat, ea: {Sub.active(xs, u) == True{} : Bool}) -> {Auth.owner_is(xs, T.Person{u}, c) == Nat.is_eq(u, c) : Bool}:
  %Equal.sym(Bool, Sub.active(xs, u), True{}, ea) : {Auth.owner_equal(Bool.pick(Maybe<&2, Nat>, _, Some{u}, None{}), c) == Nat.is_eq(u, c) : Bool}
  {==}

def target_num(-xs: List<&2, T.Fact>, -l: Nat, -target: Nat, -G: Nat -> Type, tr: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}, x: G(target)) -> G(F.number(F.field(xs, T.LinkTarget{}, l))):
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.LinkTarget{}, l), Some{target}, tr) : G(F.number(_))
  x

def target_exists(-xs: List<&2, T.Fact>, -l: Nat, -target: Nat, tr: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}) -> {F.exists(F.field(xs, T.LinkTarget{}, l)) == True{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, F.field(xs, T.LinkTarget{}, l), Some{target}, tr) : {F.exists(_) == True{} : Bool}
  {==}

def person_eo(+xs: List<&2, T.Fact>, +u: Nat, +l: Nat, +target: Nat, tr: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}, ea: {Sub.active(xs, u) == True{} : Bool}, hb: {Nat.is_eq(F.number(F.field(xs, T.LinkCreator{}, l)), u) || V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target) == True{} : Bool}) -> {(Auth.owner_is(xs, T.Person{u}, F.number(F.field(xs, T.LinkCreator{}, l))) && True{}) || Auth.can(xs, T.Person{u}, T.Manage{}, F.number(F.field(xs, T.LinkTarget{}, l))) == True{} : Bool}:
  %Equal.sym(Bool, Auth.owner_is(xs, T.Person{u}, F.number(F.field(xs, T.LinkCreator{}, l))), Nat.is_eq(u, F.number(F.field(xs, T.LinkCreator{}, l))), oe_eq(xs, u, F.number(F.field(xs, T.LinkCreator{}, l)), ea)) : {(_ && True{}) || Auth.can(xs, T.Person{u}, T.Manage{}, F.number(F.field(xs, T.LinkTarget{}, l))) == True{} : Bool}
  %Equal.sym(Bool, Auth.can(xs, T.Person{u}, T.Manage{}, F.number(F.field(xs, T.LinkTarget{}, l))), V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target), target_num(xs, l, target, t => {Auth.can(xs, T.Person{u}, T.Manage{}, t) == V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target) : Bool}, tr, {==})) : {(Nat.is_eq(u, F.number(F.field(xs, T.LinkCreator{}, l))) && True{}) || _ == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(u, F.number(F.field(xs, T.LinkCreator{}, l))), Nat.is_eq(F.number(F.field(xs, T.LinkCreator{}, l)), u), N.is_eq_sym(u, F.number(F.field(xs, T.LinkCreator{}, l)))) : {(_ && True{}) || V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target) == True{} : Bool}
  L.and_true_id(Nat.is_eq(F.number(F.field(xs, T.LinkCreator{}, l)), u), V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target), hb)

def person_dec(+xs: List<&2, T.Fact>, +u: Nat, +l: Nat, +target: Nat, -at: Nat, +tr: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}, +h: {Sub.active(xs, u) && (Nat.is_eq(F.number(F.field(xs, T.LinkCreator{}, l)), u) || V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target)) == True{} : Bool}) -> {C.decision(xs, T.Person{u}, T.RevokeLink{l}, at) == T.Permit{} : T.Decision}:
  +ea = L.and_l(Sub.active(xs, u), Nat.is_eq(F.number(F.field(xs, T.LinkCreator{}, l)), u) || V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target), h)
  rl_shape(Sub.active(xs, u), F.exists(F.field(xs, T.LinkTarget{}, l)), Auth.owner_is(xs, T.Person{u}, F.number(F.field(xs, T.LinkCreator{}, l))) && True{}, Auth.can(xs, T.Person{u}, T.Manage{}, F.number(F.field(xs, T.LinkTarget{}, l))), ea, target_exists(xs, l, target, tr), person_eo(xs, u, l, target, tr, ea, L.and_r(Sub.active(xs, u), Nat.is_eq(F.number(F.field(xs, T.LinkCreator{}, l)), u) || V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, target), h)))

def ms_oe(m1: Maybe<&2, Nat>, m2: Maybe<&2, Nat>, ex: {F.exists(m1) == True{} : Bool}, e: {S.maybe_same(m1, m2) == True{} : Bool}) -> {Auth.owner_equal(m1, F.number(m2)) == True{} : Bool}:
  match m1 m2:
    case None{} _:
      L.absurd_ft({Auth.owner_equal(None{}, F.number(m2)) == True{} : Bool}, ex)
    case Some{x} None{}:
      L.absurd_ft({Auth.owner_equal(Some{x}, F.number(None{})) == True{} : Bool}, e)
    case Some{x} Some{y}:
      e

def tok_shape(AA: Bool, m: Maybe<&2, Nat>, EX: Bool, -c: Nat, TLA: Bool, -CM: Bool, ea: {AA == True{} : Bool}, em: {F.exists(m) == True{} : Bool}, ex: {EX == True{} : Bool}, eo: {Auth.owner_equal(m, c) == True{} : Bool}, et: {TLA == True{} : Bool}) -> {Bool.pick(T.Decision, F.exists(Bool.pick(Maybe<&2, Nat>, AA, m, None{})), D.valid_then(EX, D.require((Auth.owner_equal(Bool.pick(Maybe<&2, Nat>, AA, m, None{}), c) && TLA) || CM)), T.Reject{T.Forbidden{}}) == T.Permit{} : T.Decision}:
  match AA m EX TLA:
    case True{} Some{x} True{} True{}:
      %Equal.sym(Bool, Auth.owner_equal(Some{x}, c), True{}, eo) : {D.require((_ && True{}) || CM) == T.Permit{} : T.Decision}
      {==}
    case True{} Some{x} True{} False{}:
      L.absurd_ft({D.require((Auth.owner_equal(Some{x}, c) && False{}) || CM) == T.Permit{} : T.Decision}, et)
    case True{} Some{x} False{} _:
      L.absurd_ft({D.valid_then(False{}, D.require((Auth.owner_equal(Some{x}, c) && TLA) || CM)) == T.Permit{} : T.Decision}, ex)
    case True{} None{} _ _:
      L.absurd_ft({T.Reject{T.Forbidden{}} == T.Permit{} : T.Decision}, em)
    case False{} _ _ _:
      L.absurd_ft({T.Reject{T.Forbidden{}} == T.Permit{} : T.Decision}, ea)

def token_dec(+xs: List<&2, T.Fact>, +a: Nat, +l: Nat, +target: Nat, +at: Nat, +tr: {F.field(xs, T.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}, +h: {P.active_actor(xs, T.Token{a}) && S.maybe_same(F.field(xs, T.AgentOwner{}, a), F.field(xs, T.LinkCreator{}, l)) && V.can(xs, T.Request{T.Agent{a}, at, None{}}, T.Share{}, target) == True{} : Bool}) -> {C.decision(xs, T.Token{a}, T.RevokeLink{l}, at) == T.Permit{} : T.Decision}:
  +ham = L.and_l(P.active_actor(xs, T.Token{a}) && S.maybe_same(F.field(xs, T.AgentOwner{}, a), F.field(xs, T.LinkCreator{}, l)), V.can(xs, T.Request{T.Agent{a}, at, None{}}, T.Share{}, target), h)
  +ea = L.and_l(P.active_actor(xs, T.Token{a}), S.maybe_same(F.field(xs, T.AgentOwner{}, a), F.field(xs, T.LinkCreator{}, l)), ham)
  +em = L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)), Bool.not(F.flag(xs, T.AgentRevoked{}, a)), L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)), Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), ea))
  tok_shape(F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a)) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), F.field(xs, T.AgentOwner{}, a), F.exists(F.field(xs, T.LinkTarget{}, l)), F.number(F.field(xs, T.LinkCreator{}, l)), Auth.can(xs, T.Token{a}, T.Share{}, F.number(F.field(xs, T.LinkTarget{}, l))), Auth.can(xs, T.Token{a}, T.Manage{}, F.number(F.field(xs, T.LinkTarget{}, l))), ea, em, target_exists(xs, l, target, tr), ms_oe(F.field(xs, T.AgentOwner{}, a), F.field(xs, T.LinkCreator{}, l), em, L.and_r(P.active_actor(xs, T.Token{a}), S.maybe_same(F.field(xs, T.AgentOwner{}, a), F.field(xs, T.LinkCreator{}, l)), ham)), target_num(xs, l, target, t => {Auth.can(xs, T.Token{a}, T.Share{}, t) == True{} : Bool}, tr, L.and_r(P.active_actor(xs, T.Token{a}) && S.maybe_same(F.field(xs, T.AgentOwner{}, a), F.field(xs, T.LinkCreator{}, l)), V.can(xs, T.Request{T.Agent{a}, at, None{}}, T.Share{}, target), h)))

def Links.authorized_link_revocation_succeeds(s, valid, at, u, l, target, target_record, a):
  +tr = target_record
  O.and_true(S.implies(Sub.active(Replay.snapshot(s), u) && (Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.LinkCreator{}, l)), u) || K.check(s, S.request(u), T.Manage{}, target)), S.succeeds(K.apply(s, T.Person{u}, T.RevokeLink{l}, at))), S.implies(P.active_actor(Replay.snapshot(s), T.Token{a}) && S.maybe_same(F.field(Replay.snapshot(s), T.AgentOwner{}, a), F.field(Replay.snapshot(s), T.LinkCreator{}, l)) && K.check(s, P.actor_request(T.Token{a}, at), T.Share{}, target), S.succeeds(K.apply(s, T.Token{a}, T.RevokeLink{l}, at))),
    L.impl_intro(Sub.active(Replay.snapshot(s), u) && (Nat.is_eq(F.number(F.field(Replay.snapshot(s), T.LinkCreator{}, l)), u) || K.check(s, S.request(u), T.Manage{}, target)), S.succeeds(K.apply(s, T.Person{u}, T.RevokeLink{l}, at)), h => O.succeeds_of(s, T.Person{u}, T.RevokeLink{l}, at, O.accepted(s, T.Person{u}, T.RevokeLink{l}, at, person_dec(Replay.snapshot(s), u, l, target, at, tr, h)))),
    L.impl_intro(P.active_actor(Replay.snapshot(s), T.Token{a}) && S.maybe_same(F.field(Replay.snapshot(s), T.AgentOwner{}, a), F.field(Replay.snapshot(s), T.LinkCreator{}, l)) && K.check(s, P.actor_request(T.Token{a}, at), T.Share{}, target), S.succeeds(K.apply(s, T.Token{a}, T.RevokeLink{l}, at)), h => O.succeeds_of(s, T.Token{a}, T.RevokeLink{l}, at, O.accepted(s, T.Token{a}, T.RevokeLink{l}, at, token_dec(Replay.snapshot(s), a, l, target, at, tr, h)))))
