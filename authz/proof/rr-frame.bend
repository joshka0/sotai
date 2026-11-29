import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/users.bend as Users
import ../kernel/mutations.bend as M
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib2.bend as NL2
import ./rr-lib.bend as RR

def RRC() -> List<&2, Nat>:
  [28n, 16n]

def rg_off(+cs: List<&2, Nat>, +r: T.Relation, b: Bool, eb: {Nat.is_eq(F.relation_code(r), 28n) == b : Bool}, nin: {Sub.nat_member(cs, F.relation_code(r)) == False{} : Bool}, in28: {Sub.nat_member(cs, 28n) == True{} : Bool}) -> {F.same_relation(r, T.RestrictGrant{}) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({F.same_relation(r, T.RestrictGrant{}) == False{} : Bool}, Sub.nat_member(cs, F.relation_code(r)), NL2.nm_t(cs, F.relation_code(r), 28n, N.eq_of_is_eq(F.relation_code(r), 28n, eb), in28), nin)
    case False{}:
      eb

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +u: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {RR.rr(PT, L0) == RR.rr(t, L0) : Bool}, in28: {Sub.nat_member(cs, 28n) == True{} : Bool}) -> {RR.rr(List.filter.put(T.Fact, T.Fact{r, o, u, v}, PT, IN), L0) == RR.rr(T.Fact{r, o, u, v} <> t, L0) : Bool}:
  match IN:
    case True{}:
      %ih : {RR.rrok(L0, T.Fact{r, o, u, v}) && RR.rr(PT, L0) == RR.rrok(L0, T.Fact{r, o, u, v}) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, F.same_relation(r, T.RestrictGrant{}), False{}, rg_off(cs, r, Nat.is_eq(F.relation_code(r), 28n), {==}, ein, in28)) : {RR.rr(PT, L0) == (Bool.not(_) || F.has(L0, T.Fact{T.Restricted{}, o, 0n, 0n})) && RR.rr(t, L0) : Bool}
      ih

def rr_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +in28: {Sub.nat_member(cs, 28n) == True{} : Bool}) -> {RR.rr(P.proj(cs, xs), L0) == RR.rr(xs, L0) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      ps_step(cs, r, o, u, v, P.proj(cs, t), t, L0, Sub.nat_member(cs, F.relation_code(r)), {==}, rr_projS(cs, t, L0, in28), in28)

def rr_sx(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(RRC(), ys) == P.proj(RRC(), xs) : List<&2, T.Fact>}, e: {RR.rr(xs, xs) == True{} : Bool}) -> {RR.rr(ys, xs) == True{} : Bool}:
  %rr_projS(RRC(), ys, xs, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(RRC(), ys), P.proj(RRC(), xs), fr) : {RR.rr(_, xs) == True{} : Bool}
  %Equal.sym(Bool, RR.rr(P.proj(RRC(), xs), xs), RR.rr(xs, xs), rr_projS(RRC(), xs, xs, {==})) : {_ == True{} : Bool}
  e

# Commands that leave origins and restrictions alone keep the invariant.
def rr_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +fr: {P.proj(RRC(), ys) == P.proj(RRC(), xs) : List<&2, T.Fact>}, e: {RR.rr(xs, xs) == True{} : Bool}) -> {RR.rr(ys, ys) == True{} : Bool}:
  RR.rr_L(RRC(), ys, ys, xs, {==}, fr, rr_sx(xs, ys, fr, e))
