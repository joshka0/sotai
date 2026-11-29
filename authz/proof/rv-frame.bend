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
import ./rv-lib.bend as RV

def RC() -> List<&2, Nat>:
  [27n, 22n]

def ga_off(+cs: List<&2, Nat>, +r: T.Relation, b: Bool, eb: {Nat.is_eq(F.relation_code(r), 27n) == b : Bool}, nin: {Sub.nat_member(cs, F.relation_code(r)) == False{} : Bool}, in27: {Sub.nat_member(cs, 27n) == True{} : Bool}) -> {F.same_relation(r, T.GrantAgent{}) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({F.same_relation(r, T.GrantAgent{}) == False{} : Bool}, Sub.nat_member(cs, F.relation_code(r)), NL2.nm_t(cs, F.relation_code(r), 27n, N.eq_of_is_eq(F.relation_code(r), 27n, eb), in27), nin)
    case False{}:
      eb

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +u: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {RV.rv(PT, L0) == RV.rv(t, L0) : Bool}, in27: {Sub.nat_member(cs, 27n) == True{} : Bool}) -> {RV.rv(List.filter.put(T.Fact, T.Fact{r, o, u, v}, PT, IN), L0) == RV.rv(T.Fact{r, o, u, v} <> t, L0) : Bool}:
  match IN:
    case True{}:
      %ih : {RV.rok(L0, T.Fact{r, o, u, v}) && RV.rv(PT, L0) == RV.rok(L0, T.Fact{r, o, u, v}) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, F.same_relation(r, T.GrantAgent{}), False{}, ga_off(cs, r, Nat.is_eq(F.relation_code(r), 27n), {==}, ein, in27)) : {RV.rv(PT, L0) == (Bool.not(_) || Bool.not(F.has(L0, T.Fact{T.AgentRevoked{}, u, 0n, 0n}))) && RV.rv(t, L0) : Bool}
      ih

def rv_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +in27: {Sub.nat_member(cs, 27n) == True{} : Bool}) -> {RV.rv(P.proj(cs, xs), L0) == RV.rv(xs, L0) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      ps_step(cs, r, o, u, v, P.proj(cs, t), t, L0, Sub.nat_member(cs, F.relation_code(r)), {==}, rv_projS(cs, t, L0, in27), in27)

def rv_sx(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(RC(), ys) == P.proj(RC(), xs) : List<&2, T.Fact>}, e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(ys, xs) == True{} : Bool}:
  %rv_projS(RC(), ys, xs, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(RC(), ys), P.proj(RC(), xs), fr) : {RV.rv(_, xs) == True{} : Bool}
  %Equal.sym(Bool, RV.rv(P.proj(RC(), xs), xs), RV.rv(xs, xs), rv_projS(RC(), xs, xs, {==})) : {_ == True{} : Bool}
  e

# Commands that leave agent grants and revocations alone keep the invariant.
def rv_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +fr: {P.proj(RC(), ys) == P.proj(RC(), xs) : List<&2, T.Fact>}, e: {RV.rv(xs, xs) == True{} : Bool}) -> {RV.rv(ys, ys) == True{} : Bool}:
  RV.rv_L(RC(), ys, ys, xs, {==}, fr, rv_sx(xs, ys, fr, e))
