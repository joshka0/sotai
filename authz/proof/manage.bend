import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/views.bend as V
import ../kernel/delegation.bend as D
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O

def strip_read_floor(p: Nat, b: Bool, e: {Nat.is_ge(Nat.max(p, Bool.pick(Nat, b, 1n, 0n)), 4n) == False{} : Bool}) -> {Nat.is_ge(p, 4n) == False{} : Bool}:
  match p b:
    case 0n _:
      {==}
    case 1n+0n _:
      {==}
    case 1n+1n+0n _:
      {==}
    case 1n+1n+1n+0n _:
      {==}
    case 1n+1n+1n+1n+k True{}:
      L.clash({Nat.is_ge(4n+k, 4n) == False{} : Bool}, Nat.is_ge(k, 0n), N.ge_zero(k), e)
    case 1n+1n+1n+1n+k False{}:
      e

def ur_shape(A: Bool, +AL: Bool, +M: Nat, +pub: Nat, +b: Bool, e: {Nat.is_ge(Nat.max(Bool.pick(Nat, A, Nat.max(Bool.pick(Nat, A && AL, M, 0n), pub), 0n), Bool.pick(Nat, b, 1n, 0n)), 4n) == False{} : Bool}) -> {Nat.is_eq(Bool.pick(Nat, A && AL, M, 0n), 4n) == False{} : Bool}:
  match A:
    case True{}:
      N.eq4_of_max(Bool.pick(Nat, AL, M, 0n), pub, strip_read_floor(Nat.max(Bool.pick(Nat, AL, M, 0n), pub), b, e))
    case False{}:
      {==}

# Without the Manage check, a user is not a resource manager.
def not_manages(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, e: {V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) == False{} : Bool}) -> {D.manages(xs, u, r) == False{} : Bool}:
  ur_shape(Sub.active(xs, u), Tree.alive(xs, r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), T.manager()), T.manager(), 0n)), Anonymous.public_role(xs, 0n, None{}, r), Sub.admin(xs, u) && Tree.alive(xs, r), e)

# The Bool skeleton of D.grant_decision.
def gshape(+auth: Bool, +known: Bool, +valid: Bool) -> T.Decision:
  Bool.pick(T.Decision, auth, Bool.pick(T.Decision, known, D.valid_then(valid, T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Reject{T.Forbidden{}})

def g_forbid(auth: Bool, -known: Bool, -valid: Bool, e: {auth == False{} : Bool}) -> {O.rej(gshape(auth, known, valid)) == True{} : Bool}:
  match auth:
    case True{}:
      L.absurd({O.rej(gshape(True{}, known, valid)) == True{} : Bool}, e)
    case False{}:
      {==}

def g_invalid(auth: Bool, known: Bool, valid: Bool, e: {valid == False{} : Bool}) -> {O.rej(gshape(auth, known, valid)) == True{} : Bool}:
  match auth known valid:
    case True{} True{} True{}:
      L.absurd({O.rej(gshape(True{}, True{}, True{})) == True{} : Bool}, e)
    case True{} True{} False{}:
      {==}
    case True{} False{} _:
      {==}
    case False{} _ _:
      {==}

def gd_forbid(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +g: T.Subject, +rank: Nat, +rv: Bool, e: {D.manages(xs, u, r) || D.recover(xs, u, r, g) == False{} : Bool}) -> {O.rej(D.grant_decision(xs, u, r, g, rank, rv)) == True{} : Bool}:
  g_forbid(D.manages(xs, u, r) || D.recover(xs, u, r, g), D.grantee_known_to(xs, u, g) || (rv && Nat.is_gt(F.grant_value(xs, g, r), 0n)), Tree.alive(xs, r) && (D.grant_target(xs, g) || (rv && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (rv || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), e)

def g_forbid_eq(auth: Bool, -known: Bool, -valid: Bool, e: {auth == False{} : Bool}) -> {gshape(auth, known, valid) == T.Reject{T.Forbidden{}} : T.Decision}:
  match auth:
    case True{}:
      L.absurd({gshape(True{}, known, valid) == T.Reject{T.Forbidden{}} : T.Decision}, e)
    case False{}:
      {==}

def g_permit(auth: Bool, known: Bool, valid: Bool, ea: {auth == True{} : Bool}, ek: {known == True{} : Bool}, ev: {valid == True{} : Bool}) -> {gshape(auth, known, valid) == T.Permit{} : T.Decision}:
  match auth known valid:
    case True{} True{} True{}:
      {==}
    case True{} True{} False{}:
      L.absurd_ft({gshape(True{}, True{}, False{}) == T.Permit{} : T.Decision}, ev)
    case True{} False{} _:
      L.absurd_ft({gshape(True{}, False{}, valid) == T.Permit{} : T.Decision}, ek)
    case False{} _ _:
      L.absurd_ft({gshape(False{}, known, valid) == T.Permit{} : T.Decision}, ea)

def b4(ad: Bool, al: Bool, p: Bool, vi: Bool, e: {ad && vi == False{} : Bool}) -> {ad && al && p && vi == False{} : Bool}:
  match ad al p vi:
    case True{} True{} True{} True{}:
      L.absurd({True{} == False{} : Bool}, e)
    case True{} True{} True{} False{}:
      {==}
    case True{} True{} False{} _:
      {==}
    case True{} False{} _ _:
      {==}
    case False{} _ _ _:
      {==}

def no_recovery(ad: Bool, al: Bool, k: Bool, +p: Nat, e: {ad && Nat.is_ge(Nat.max(p, Bool.pick(Nat, ad && al, 1n, 0n)), 1n) == False{} : Bool}) -> {ad && al && k == False{} : Bool}:
  match ad al k:
    case False{} _ _:
      {==}
    case True{} False{} _:
      {==}
    case True{} True{} False{}:
      {==}
    case True{} True{} True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(Nat.max(p, 1n), 1n), N.ge_max_r(p, 1n, 1n, {==}), e)

def rec_false(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, g: T.Subject, -rank: Nat, e: {Sub.admin(xs, u) && V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r) == False{} : Bool}) -> {D.recover(xs, u, r, g) == False{} : Bool}:
  match g:
    case T.User{v}:
      no_recovery(Sub.admin(xs, u), Tree.alive(xs, r), Nat.is_eq(Tree.node_kind(xs, r), 2n), V.granted_role(xs, T.Request{T.User{u}, 0n, None{}}, r), e)
    case T.Group{h}:
      no_recovery(Sub.admin(xs, u), Tree.alive(xs, r), Nat.is_eq(Tree.node_kind(xs, r), 2n), V.granted_role(xs, T.Request{T.User{u}, 0n, None{}}, r), e)
    case T.Agent{a}:
      {==}
    case T.Anonymous{}:
      {==}

def gd_forbid_eq(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +g: T.Subject, +rank: Nat, +rv: Bool, e: {D.manages(xs, u, r) || D.recover(xs, u, r, g) == False{} : Bool}) -> {D.grant_decision(xs, u, r, g, rank, rv) == T.Reject{T.Forbidden{}} : T.Decision}:
  g_forbid_eq(D.manages(xs, u, r) || D.recover(xs, u, r, g), D.grantee_known_to(xs, u, g) || (rv && Nat.is_gt(F.grant_value(xs, g, r), 0n)), Tree.alive(xs, r) && (D.grant_target(xs, g) || (rv && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (rv || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), e)
