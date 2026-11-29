import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./af-frame.bend as AFr
import ./uk-lib.bend as UL

def UKA() -> List<&2, Nat>:
  [0n, 14n, 28n, 30n, 32n, 33n]

def subn(sub: List<&2, Nat>, +cs: List<&2, Nat>) -> Bool:
  match sub:
    case Nil{}:
      True{}
    case +h <> t:
      Sub.nat_member(cs, h) && subn(t, cs)

# A relation outside cs is outside every sublist of cs.
def nm_sub(sub: List<&2, Nat>, +cs: List<&2, Nat>, +r: T.Relation, +nin: {Sub.nat_member(cs, F.relation_code(r)) == False{} : Bool}, inc: {subn(sub, cs) == True{} : Bool}) -> {Sub.nat_member(sub, F.relation_code(r)) == False{} : Bool}:
  match sub:
    case Nil{}:
      {==}
    case +h <> +t:
      +i2 = inc
      Ox.or_false(Nat.is_eq(h, F.relation_code(r)), Sub.nat_member(t, F.relation_code(r)), AFr.sy(h, F.relation_code(r), TF.off_k(cs, r, h, Nat.is_eq(F.relation_code(r), h), {==}, nin, L.and_l(Sub.nat_member(cs, h), subn(t, cs), i2))), nm_sub(t, cs, r, nin, L.and_r(Sub.nat_member(cs, h), subn(t, cs), i2)))

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {UL.uk(PT, L0) == UL.uk(t, L0) : Bool}, +inc: {subn(UL.UKC(), cs) == True{} : Bool}) -> {UL.uk(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN), L0) == UL.uk(T.Fact{r, o, s, v} <> t, L0) : Bool}:
  match IN:
    case True{}:
      %ih : {UL.uok(L0, T.Fact{r, o, s, v}) && UL.uk(PT, L0) == UL.uok(L0, T.Fact{r, o, s, v}) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, Sub.nat_member(UL.UKC(), F.relation_code(r)), False{}, nm_sub(UL.UKC(), cs, r, ein, inc)) : {UL.uk(PT, L0) == (Bool.not(_) || F.flag(L0, T.KnownUser{}, UL.who(r, o, s))) && UL.uk(t, L0) : Bool}
      ih

def uk_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +inc: {subn(UL.UKC(), cs) == True{} : Bool}) -> {UL.uk(P.proj(cs, xs), L0) == UL.uk(xs, L0) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ps_step(cs, r, o, s, v, P.proj(cs, t), t, L0, Sub.nat_member(cs, F.relation_code(r)), {==}, uk_projS(cs, t, L0, inc), inc)

def uk_via(+cs: List<&2, Nat>, +zs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +inc: {subn(UL.UKC(), cs) == True{} : Bool}, fr: {P.proj(cs, ys) == P.proj(cs, zs) : List<&2, T.Fact>}, up: {UL.uk(zs, ys) == True{} : Bool}) -> {UL.uk(ys, ys) == True{} : Bool}:
  %uk_projS(cs, ys, ys, inc) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(cs, ys), P.proj(cs, zs), fr) : {UL.uk(_, ys) == True{} : Bool}
  %Equal.sym(Bool, UL.uk(P.proj(cs, zs), ys), UL.uk(zs, ys), uk_projS(cs, zs, ys, inc)) : {_ == True{} : Bool}
  up

# Commands that leave users, grants and origins alone keep the invariant.
def uk_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +fr: {P.proj(UKA(), ys) == P.proj(UKA(), xs) : List<&2, T.Fact>}, +fr0: {P.proj([0n], ys) == P.proj([0n], xs) : List<&2, T.Fact>}, e: {UL.UK(xs) == True{} : Bool}) -> {UL.UK(ys) == True{} : Bool}:
  uk_via(UKA(), xs, ys, {==}, fr, UL.uk_L(xs, ys, xs, fr0, e))
