import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./fs-gv.bend as G1

def mm(+u: Nat, +r: Nat, h: T.Fact) -> Bool:
  match h:
    case T.Fact{a, b, c, +d}:
      F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d))

def mz(+a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +u: Nat, +r: Nat, k: {Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)) == True{} : Bool}) -> {F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(a), 14n), Nat.is_eq(14n, F.relation_code(a)), N.is_eq_sym(F.relation_code(a), 14n)) : {(((_ && Nat.is_eq(b, r)) && Nat.is_eq(c, u)) && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(b, r), Nat.is_eq(r, b), N.is_eq_sym(b, r)) : {(((Nat.is_eq(14n, F.relation_code(a)) && _) && Nat.is_eq(c, u)) && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(c, u), Nat.is_eq(u, c), N.is_eq_sym(c, u)) : {(((Nat.is_eq(14n, F.relation_code(a)) && Nat.is_eq(r, b)) && _) && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(14n, F.relation_code(a)) && Nat.is_eq(r, b) && Nat.is_eq(u, c), False{}, L.not_true(Nat.is_eq(14n, F.relation_code(a)) && Nat.is_eq(r, b) && Nat.is_eq(u, c), k)) : {(_ && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  {==}

def z0(K: Bool, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +D: List<&2, T.Fact>, +u: Nat, +r: Nat, ek: {Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)) == K : Bool}, ih: {F.grant_value(D, T.User{u}, r) == 0n : Nat}) -> {F.grant_value(List.filter.put(T.Fact, T.Fact{a, b, c, d}, D, K), T.User{u}, r) == 0n : Nat}:
  match K:
    case True{}:
      %Equal.sym(Bool, F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)), False{}, mz(a, b, c, d, u, r, ek)) : {Bool.pick(Nat, _, d, F.grant_value(D, T.User{u}, r)) == 0n : Nat}
      ih
    case False{}:
      ih

# Dropping a grant key removes its value.
def gv_dk0(X: List<&2, T.Fact>, +u: Nat, +r: Nat, +k2: Nat) -> {F.grant_value(F.drop_key(X, T.Fact{T.GrantUser{}, r, u, k2}), T.User{u}, r) == 0n : Nat}:
  match X:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      z0(Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(r, b) && Nat.is_eq(u, c)), a, b, c, d, F.drop_key(t, T.Fact{T.GrantUser{}, r, u, k2}), u, r, {==}, gv_dk0(t, u, r, k2))

def mfe(+u: Nat, +r: Nat, +h: T.Fact, +g: T.Fact, he: {F.fact_eq(h, g) == True{} : Bool}, mg: {mm(u, r, g) == False{} : Bool}) -> {mm(u, r, h) == False{} : Bool}:
  %Equal.sym(T.Fact, h, g, FL.fact_eq_eq(h, g, he)) : {mm(u, r, _) == False{} : Bool}
  mg

# Removing a non-matching fact leaves grant values alone.
def gv_rm(Y: List<&2, T.Fact>, +g: T.Fact, +u: Nat, +r: Nat, +mg: {mm(u, r, g) == False{} : Bool}) -> {F.grant_value(F.remove(Y, g), T.User{u}, r) == F.grant_value(Y, T.User{u}, r) : Nat}:
  match Y:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      G1.gv_fk(Bool.not(F.fact_eq(T.Fact{a, b, c, d}, g)), a, b, c, d, F.remove(t, g), t, u, r, k => mfe(u, r, T.Fact{a, b, c, d}, g, L.not_true_t(F.fact_eq(T.Fact{a, b, c, d}, g), k), mg), gv_rm(t, g, u, r, mg))

def trn(-x: Nat, -y: Nat, -z: Nat, e1: {x == y : Nat}, e2: {y == z : Nat}) -> {x == z : Nat}:
  %e2 : {x == _ : Nat}
  e1

def wr(rank: Nat, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat) -> {F.grant_value(M.write_grant(acc, T.User{u}, r, rank), T.User{u}, r) == rank : Nat}:
  match rank:
    case 0n:
      gv_dk0(F.drop_key(acc, T.Fact{T.RestrictGrant{}, r, u, 0n}), u, r, 0n)
    case 1n+(+p):
      %Equal.sym(Bool, Nat.is_eq(r, r), True{}, N.is_eq_refl(r)) : {Bool.pick(Nat, (((True{} && _) && Nat.is_eq(u, u)) && Nat.is_eq(1n+p, 1n+p)) || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.User{u}, r)) == 1n+p : Nat}
      %Equal.sym(Bool, Nat.is_eq(u, u), True{}, N.is_eq_refl(u)) : {Bool.pick(Nat, ((True{} && _) && Nat.is_eq(1n+p, 1n+p)) || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.User{u}, r)) == 1n+p : Nat}
      %Equal.sym(Bool, Nat.is_eq(1n+p, 1n+p), True{}, N.is_eq_refl(1n+p)) : {Bool.pick(Nat, (True{} && _) || False{}, 1n+p, F.grant_value(F.remove(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, r, u, 0n}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.Fact{T.GrantUser{}, r, u, 1n+p}), T.User{u}, r)) == 1n+p : Nat}
      {==}

def mg_ne(+u: Nat, +r: Nat, +rp: Nat, +k: Nat, ne: {Nat.is_eq(rp, r) == False{} : Bool}) -> {mm(u, r, T.Fact{T.GrantUser{}, rp, u, k}) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(rp, r), False{}, ne) : {(((True{} && _) && Nat.is_eq(u, u)) && Nat.is_eq(k, k)) || False{} == False{} : Bool}
  {==}

def wo(rank: Nat, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rp: Nat, +ne: {Nat.is_eq(rp, r) == False{} : Bool}) -> {F.grant_value(M.write_grant(acc, T.User{u}, rp, rank), T.User{u}, r) == F.grant_value(acc, T.User{u}, r) : Nat}:
  match rank:
    case 0n:
      trn(F.grant_value(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 0n}), T.User{u}, r), F.grant_value(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.User{u}, r), F.grant_value(acc, T.User{u}, r), G1.gv_dk_gu(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), u, r, rp, 0n, ne), G1.gv_dk_rg(acc, u, r, rp, u))
    case 1n+(+p):
      +mgf = mg_ne(u, r, rp, 1n+p, ne)
      %Equal.sym(Bool, mm(u, r, T.Fact{T.GrantUser{}, rp, u, 1n+p}), False{}, mgf) : {Bool.pick(Nat, _, 1n+p, F.grant_value(F.remove(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.User{u}, r)) == F.grant_value(acc, T.User{u}, r) : Nat}
      trn(F.grant_value(F.remove(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.User{u}, r), F.grant_value(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.User{u}, r), F.grant_value(acc, T.User{u}, r), gv_rm(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.Fact{T.GrantUser{}, rp, u, 1n+p}, u, r, mgf), trn(F.grant_value(F.drop_key(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.Fact{T.GrantUser{}, rp, u, 1n+p}), T.User{u}, r), F.grant_value(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), T.User{u}, r), F.grant_value(acc, T.User{u}, r), G1.gv_dk_gu(F.drop_key(acc, T.Fact{T.RestrictGrant{}, rp, u, 0n}), u, r, rp, 1n+p, ne), G1.gv_dk_rg(acc, u, r, rp, u)))

def wb(b: Bool, +acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rp: Nat, +rank: Nat, eb: {Nat.is_eq(rp, r) == b : Bool}) -> {F.grant_value(M.write_grant(acc, T.User{u}, rp, rank), T.User{u}, r) == Bool.pick(Nat, b, rank, F.grant_value(acc, T.User{u}, r)) : Nat}:
  match b:
    case True{}:
      %Equal.sym(Nat, rp, r, N.eq_of_is_eq(rp, r, eb)) : {F.grant_value(M.write_grant(acc, T.User{u}, _, rank), T.User{u}, r) == rank : Nat}
      wr(rank, acc, u, r)
    case False{}:
      wo(rank, acc, u, r, rp, eb)

# Writing a grant sets this value only for its own resource.
def gv_wg(+acc: List<&2, T.Fact>, +u: Nat, +r: Nat, +rp: Nat, +rank: Nat) -> {F.grant_value(M.write_grant(acc, T.User{u}, rp, rank), T.User{u}, r) == Bool.pick(Nat, Nat.is_eq(rp, r), rank, F.grant_value(acc, T.User{u}, r)) : Nat}:
  wb(Nat.is_eq(rp, r), acc, u, r, rp, rank, {==})
