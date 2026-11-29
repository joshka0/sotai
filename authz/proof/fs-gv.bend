import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL

# One filter step keeps the grant value when it drops only non-matching facts.
def gv_fk(K: Bool, +a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +D: List<&2, T.Fact>, -t: List<&2, T.Fact>, +u: Nat, +r: Nat, mf: {K == False{} : Bool} -> {F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)) == False{} : Bool}, ih: {F.grant_value(D, T.User{u}, r) == F.grant_value(t, T.User{u}, r) : Nat}) -> {F.grant_value(List.filter.put(T.Fact, T.Fact{a, b, c, d}, D, K), T.User{u}, r) == F.grant_value(T.Fact{a, b, c, d} <> t, T.User{u}, r) : Nat}:
  match K:
    case True{}:
      %ih : {Bool.pick(Nat, F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)), d, F.grant_value(D, T.User{u}, r)) == Bool.pick(Nat, F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)), d, _) : Nat}
      {==}
    case False{}:
      %Equal.sym(Bool, F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)), False{}, mf({==})) : {F.grant_value(D, T.User{u}, r) == Bool.pick(Nat, _, d, F.grant_value(t, T.User{u}, r)) : Nat}
      ih

def m_rg(+a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +u: Nat, +r: Nat, +rp: Nat, +uq: Nat, k: {Bool.not(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(rp, b) && Nat.is_eq(uq, c)) == False{} : Bool}) -> {F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)) == False{} : Bool}:
  +h = L.not_true_t(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(rp, b) && Nat.is_eq(uq, c), k)
  %N.eq_of_is_eq(28n, F.relation_code(a), L.and_l(Nat.is_eq(28n, F.relation_code(a)), Nat.is_eq(rp, b), L.and_l(Nat.is_eq(28n, F.relation_code(a)) && Nat.is_eq(rp, b), Nat.is_eq(uq, c), h))) : {(((Nat.is_eq(_, 14n) && Nat.is_eq(b, r)) && Nat.is_eq(c, u)) && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  {==}

# Dropping an origin key leaves grant values alone.
def gv_dk_rg(X: List<&2, T.Fact>, +u: Nat, +r: Nat, +rp: Nat, +uq: Nat) -> {F.grant_value(F.drop_key(X, T.Fact{T.RestrictGrant{}, rp, uq, 0n}), T.User{u}, r) == F.grant_value(X, T.User{u}, r) : Nat}:
  match X:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      gv_fk(Bool.not(F.same_relation(T.RestrictGrant{}, a) && Nat.is_eq(rp, b) && Nat.is_eq(uq, c)), a, b, c, d, F.drop_key(t, T.Fact{T.RestrictGrant{}, rp, uq, 0n}), t, u, r, k => m_rg(a, b, c, d, u, r, rp, uq, k), gv_dk_rg(t, u, r, rp, uq))

def ff(x: Bool, -y: Bool, -z: Bool) -> {(((x && False{}) && y) && z) || False{} == False{} : Bool}:
  match x:
    case True{}:
      {==}
    case False{}:
      {==}

def m_gu(+a: T.Relation, +b: Nat, +c: Nat, +d: Nat, +u: Nat, +r: Nat, +rp: Nat, +k2: Nat, ne: {Nat.is_eq(rp, r) == False{} : Bool}, k: {Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(rp, b) && Nat.is_eq(u, c)) == False{} : Bool}) -> {F.has([T.Fact{a, b, c, d}], F.numbered_grant(T.User{u}, r, d)) == False{} : Bool}:
  +h = L.not_true_t(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(rp, b) && Nat.is_eq(u, c), k)
  %N.eq_of_is_eq(rp, b, L.and_r(Nat.is_eq(14n, F.relation_code(a)), Nat.is_eq(rp, b), L.and_l(Nat.is_eq(14n, F.relation_code(a)) && Nat.is_eq(rp, b), Nat.is_eq(u, c), h))) : {(((Nat.is_eq(F.relation_code(a), 14n) && Nat.is_eq(_, r)) && Nat.is_eq(c, u)) && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(rp, r), False{}, ne) : {(((Nat.is_eq(F.relation_code(a), 14n) && _) && Nat.is_eq(c, u)) && Nat.is_eq(d, d)) || False{} == False{} : Bool}
  ff(Nat.is_eq(F.relation_code(a), 14n), Nat.is_eq(c, u), Nat.is_eq(d, d))

# Dropping another resource's grant key leaves this grant value alone.
def gv_dk_gu(X: List<&2, T.Fact>, +u: Nat, +r: Nat, +rp: Nat, +k2: Nat, +ne: {Nat.is_eq(rp, r) == False{} : Bool}) -> {F.grant_value(F.drop_key(X, T.Fact{T.GrantUser{}, rp, u, k2}), T.User{u}, r) == F.grant_value(X, T.User{u}, r) : Nat}:
  match X:
    case Nil{}:
      {==}
    case T.Fact{+a, +b, +c, +d} <> +t:
      gv_fk(Bool.not(F.same_relation(T.GrantUser{}, a) && Nat.is_eq(rp, b) && Nat.is_eq(u, c)), a, b, c, d, F.drop_key(t, T.Fact{T.GrantUser{}, rp, u, k2}), t, u, r, k => m_gu(a, b, c, d, u, r, rp, k2, ne, k), gv_dk_gu(t, u, r, rp, k2, ne))
