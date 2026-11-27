import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./cu-lib.bend as CL
import ./cu-lib2.bend as CL2

def hd(+o: Nat, +L0: List<&2, Nat>, K: Bool, ek: {K == True{} : Bool}, u: {S.unique_ids(List.filter.put(Nat, o, L0, K)) == True{} : Bool}) -> {V.listed(L0, o) == False{} : Bool}:
  match K:
    case True{}:
      L.not_true(V.listed(L0, o), L.and_l(Bool.not(V.listed(L0, o)), S.unique_ids(L0), u))
    case False{}:
      L.absurd_ft({V.listed(L0, o) == False{} : Bool}, ek)

def nlo(+o: Nat, +id: Nat, +L0: List<&2, Nat>, eo: {o == id : Nat}, u: {S.unique_ids(o <> L0) == True{} : Bool}) -> {V.listed(L0, id) == False{} : Bool}:
  %eo : {V.listed(L0, _) == False{} : Bool}
  L.not_true(V.listed(L0, o), L.and_l(Bool.not(V.listed(L0, o)), S.unique_ids(L0), u))

def gk(+o: Nat, +Lt: List<&2, Nat>, +LD: List<&2, Nat>, K: Bool, +id: Nat, ih: {V.listed(LD, id) == False{} : Bool}, u: {S.unique_ids(List.filter.put(Nat, o, Lt, K)) == True{} : Bool}, lt: {V.listed(Lt, id) == True{} : Bool}, b: Bool, eb: {Nat.is_eq(o, id) == b : Bool}) -> {V.listed(List.filter.put(Nat, o, LD, K), id) == False{} : Bool}:
  match K:
    case True{}:
      match b:
        case True{}:
          L.clash({Nat.is_eq(o, id) || V.listed(LD, id) == False{} : Bool}, V.listed(Lt, id), lt, nlo(o, id, Lt, N.eq_of_is_eq(o, id, eb), u))
        case False{}:
          Ox.or_false(Nat.is_eq(o, id), V.listed(LD, id), eb, ih)
    case False{}:
      ih

def gn(+q: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, c: Bool, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id) == c : Bool}, +ex: {F.exists(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, rel, id))(Unit{})) == True{} : Bool}, +u: {S.unique_ids(List.filter.put(Nat, o, V.candidates(t), CL.rg(q))) == True{} : Bool}, +inr: {CL.rg(rel) == True{} : Bool}, ih: {F.exists(F.field(t, rel, id)) == True{} : Bool} -> {V.listed(V.candidates(F.drop_field(t, rel, id)), id) == False{} : Bool}) -> {V.listed(V.candidates(List.filter.put(T.Fact, T.Fact{q, o, s, v}, F.drop_field(t, rel, id), Bool.not(c))), id) == False{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      +l = hd(o, V.candidates(t), CL.rg(q), CL2.rg_eq(q, rel, L.and_l(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2), inr), u)
      %N.eq_of_is_eq(o, id, L.and_r(Nat.is_eq(F.relation_code(q), F.relation_code(rel)), Nat.is_eq(o, id), ec2)) : {V.listed(V.candidates(F.drop_field(t, rel, id)), _) == False{} : Bool}
      CL.nl_df(t, rel, id, o, l)
    case False{}:
      gk(o, V.candidates(t), V.candidates(F.drop_field(t, rel, id)), CL.rg(q), id, ih(ex), u, CL2.ex_listed(t, rel, id, ex, inr), Nat.is_eq(o, id), {==})

# Dropping the field of a unique candidate removes it from the candidates.
def gone(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, u: {S.unique_ids(V.candidates(xs)) == True{} : Bool}, ex: {F.exists(F.field(xs, rel, id)) == True{} : Bool}, +inr: {CL.rg(rel) == True{} : Bool}) -> {V.listed(V.candidates(F.drop_field(xs, rel, id)), id) == False{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +u2 = u
      gn(q, o, s, v, t, rel, id, Nat.is_eq(F.relation_code(q), F.relation_code(rel)) && Nat.is_eq(o, id), {==}, ex, u2, inr, x => gone(t, rel, id, CL.un_drop(o, V.candidates(t), CL.rg(q), u2), x, inr))
