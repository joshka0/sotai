import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./has.bend as H
import ./proj.bend as P
import ./ni-lib3.bend as NL3
import ./uq-lib.bend as U
import ./rr-norg.bend as NG

# Every origin of r names subject s0.
def allsub(scan: List<&2, T.Fact>, +r: Nat, +s0: Nat) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case T.Fact{+q, o, s, v} <> t:
      (Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) || Nat.is_eq(s, s0)) && allsub(t, r, s0)

def norg_as(scan: List<&2, T.Fact>, +r: Nat, +s0: Nat, e: {NG.norg(scan, r) == True{} : Bool}) -> {allsub(scan, r, s0) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) || Nat.is_eq(s, s0), allsub(t, r, s0), L.or_true_l(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), Nat.is_eq(s, s0), L.and_l(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), e2)), norg_as(t, r, s0, L.and_r(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), NG.norg(t, r), e2)))

def nq(+r2: T.Relation, +o2: Nat, -s2: Nat, -w2: Nat, +q: T.Relation, +o: Nat, -s: Nat, -w: Nat, +r: Nat, eq: {F.relation_code(q) == 28n : Nat}, eo: {o == r : Nat}, e: {Bool.not(U.sk(False{}, T.Fact{r2, o2, s2, w2}, T.Fact{q, o, s, w})) == True{} : Bool}) -> {Bool.not(F.same_relation(r2, T.RestrictGrant{}) && Nat.is_eq(o2, r)) == True{} : Bool}:
  %eq : {Bool.not(Nat.is_eq(F.relation_code(r2), _) && Nat.is_eq(o2, r)) == True{} : Bool}
  %eo : {Bool.not(Nat.is_eq(F.relation_code(r2), F.relation_code(q)) && Nat.is_eq(o2, _)) == True{} : Bool}
  %H.andt(Nat.is_eq(F.relation_code(r2), F.relation_code(q)) && Nat.is_eq(o2, o)) : {Bool.not(_) == True{} : Bool}
  e

def nk_norg(t: List<&2, T.Fact>, +q: T.Relation, +o: Nat, +s: Nat, +w: Nat, +r: Nat, +eq: {F.relation_code(q) == 28n : Nat}, +eo: {o == r : Nat}, e: {U.nk(False{}, t, T.Fact{q, o, s, w}) == True{} : Bool}) -> {NG.norg(t, r) == True{} : Bool}:
  match t:
    case Nil{}:
      {==}
    case T.Fact{+r2, +o2, +s2, +w2} <> +t2:
      +e2 = e
      Ox.and_true(Bool.not(F.same_relation(r2, T.RestrictGrant{}) && Nat.is_eq(o2, r)), NG.norg(t2, r), nq(r2, o2, s2, w2, q, o, s, w, r, eq, eo, L.and_l(Bool.not(U.sk(False{}, T.Fact{r2, o2, s2, w2}, T.Fact{q, o, s, w})), U.nk(False{}, t2, T.Fact{q, o, s, w}), e2)), nk_norg(t2, q, o, s, w, r, eq, eo, L.and_r(Bool.not(U.sk(False{}, T.Fact{r2, o2, s2, w2}, T.Fact{q, o, s, w})), U.nk(False{}, t2, T.Fact{q, o, s, w}), e2)))

def in28(+q: T.Relation, -o: Nat, -s: Nat, -w: Nat, e: {Nat.is_eq(F.relation_code(q), 28n) == True{} : Bool}) -> {P.in_fact([28n], T.Fact{q, o, s, w}) == True{} : Bool}:
  %N.is_eq_sym(F.relation_code(q), 28n) : {_ || False{} == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), 28n), True{}, e) : {_ || False{} == True{} : Bool}
  {==}

def as_pick(c: Bool, +q: T.Relation, +o: Nat, +s: Nat, +w: Nat, +t: List<&2, T.Fact>, +r: Nat, ec: {Nat.is_eq(F.relation_code(q), F.relation_code(T.RestrictGrant{})) && Nat.is_eq(o, r) == c : Bool}, hd: {Bool.not(P.in_fact([28n], T.Fact{q, o, s, w})) || U.nk(False{}, t, T.Fact{q, o, s, w}) == True{} : Bool}, ih: {allsub(t, r, F.number(F.field(t, T.RestrictGrant{}, r))) == True{} : Bool}) -> {allsub(T.Fact{q, o, s, w} <> t, r, F.number(Bool.pick(Unit -> Maybe<&2, Nat>, c, u => Some{s}, u => F.field(t, T.RestrictGrant{}, r))(Unit{}))) == True{} : Bool}:
  match c:
    case True{}:
      +ec2 = ec
      +c1 = L.and_l(Nat.is_eq(F.relation_code(q), 28n), Nat.is_eq(o, r), ec2)
      Ox.and_true(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)) || Nat.is_eq(s, s), allsub(t, r, s), L.or_true_r2(Bool.not(F.same_relation(q, T.RestrictGrant{}) && Nat.is_eq(o, r)), Nat.is_eq(s, s), N.is_eq_refl(s)), norg_as(t, r, s, nk_norg(t, q, o, s, w, r, N.eq_of_is_eq(F.relation_code(q), 28n, c1), N.eq_of_is_eq(o, r, L.and_r(Nat.is_eq(F.relation_code(q), 28n), Nat.is_eq(o, r), ec2)), NL3.ont(P.in_fact([28n], T.Fact{q, o, s, w}), U.nk(False{}, t, T.Fact{q, o, s, w}), hd, in28(q, o, s, w, c1)))))
    case False{}:
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(q), F.relation_code(T.RestrictGrant{})) && Nat.is_eq(o, r), False{}, ec) : {(Bool.not(_) || Nat.is_eq(s, F.number(F.field(t, T.RestrictGrant{}, r)))) && allsub(t, r, F.number(F.field(t, T.RestrictGrant{}, r))) == True{} : Bool}
      ih

# With unique origins, every origin of r names the subject of its field.
def as_of(scan: List<&2, T.Fact>, +r: Nat, uq: {U.uq(False{}, [28n], scan) == True{} : Bool}) -> {allsub(scan, r, F.number(F.field(scan, T.RestrictGrant{}, r))) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+q, +o, +s, +w} <> +t:
      +u2 = uq
      as_pick(Nat.is_eq(F.relation_code(q), F.relation_code(T.RestrictGrant{})) && Nat.is_eq(o, r), q, o, s, w, t, r, {==}, L.and_l(Bool.not(P.in_fact([28n], T.Fact{q, o, s, w})) || U.nk(False{}, t, T.Fact{q, o, s, w}), U.uq(False{}, [28n], t), u2), as_of(t, r, L.and_r(Bool.not(P.in_fact([28n], T.Fact{q, o, s, w})) || U.nk(False{}, t, T.Fact{q, o, s, w}), U.uq(False{}, [28n], t), u2)))
