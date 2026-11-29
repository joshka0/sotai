import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./af-lib.bend as AL

def afok_L(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, h: T.Fact, +in18: {Sub.nat_member(cs, 18n) == True{} : Bool}, +in22: {Sub.nat_member(cs, 22n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {AL.afok(L1, h) == AL.afok(L2, h) : Bool}:
  match h:
    case T.Fact{+r, +o, +s, +v}:
      %Equal.sym(Bool, AL.reg(L1, o), AL.reg(L2, o), AL.reg_L(cs, L1, L2, o, in18, in22, fr)) : {Bool.not(Sub.nat_member(AL.AFC(), F.relation_code(r))) || _ == AL.afok(L2, T.Fact{r, o, s, v}) : Bool}
      {==}

# Only owner and revocation facts of L matter.
def af_L(+cs: List<&2, Nat>, scan: List<&2, T.Fact>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +in18: {Sub.nat_member(cs, 18n) == True{} : Bool}, +in22: {Sub.nat_member(cs, 22n) == True{} : Bool}, +fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}, e: {AL.af(scan, L2) == True{} : Bool}) -> {AL.af(scan, L1) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      %Equal.sym(Bool, AL.afok(L1, h), AL.afok(L2, h), afok_L(cs, L1, L2, h, in18, in22, fr)) : {_ && AL.af(t, L1) == True{} : Bool}
      Ox.and_true(AL.afok(L2, h), AL.af(t, L1), L.and_l(AL.afok(L2, h), AL.af(t, L2), e2), af_L(cs, t, L1, L2, in18, in22, fr, L.and_r(AL.afok(L2, h), AL.af(t, L2), e2)))

def sy(+k: Nat, +c: Nat, e: {Nat.is_eq(c, k) == False{} : Bool}) -> {Nat.is_eq(k, c) == False{} : Bool}:
  %N.is_eq_sym(c, k) : {_ == False{} : Bool}
  e

def nm3(+cs: List<&2, Nat>, +r: T.Relation, +nin: {Sub.nat_member(cs, F.relation_code(r)) == False{} : Bool}, +in19: {Sub.nat_member(cs, 19n) == True{} : Bool}, +in20: {Sub.nat_member(cs, 20n) == True{} : Bool}, +in21: {Sub.nat_member(cs, 21n) == True{} : Bool}) -> {Sub.nat_member(AL.AFC(), F.relation_code(r)) == False{} : Bool}:
  Ox.or_false(Nat.is_eq(19n, F.relation_code(r)), Nat.is_eq(20n, F.relation_code(r)) || (Nat.is_eq(21n, F.relation_code(r)) || False{}), sy(19n, F.relation_code(r), TF.off_k(cs, r, 19n, Nat.is_eq(F.relation_code(r), 19n), {==}, nin, in19)), Ox.or_false(Nat.is_eq(20n, F.relation_code(r)), Nat.is_eq(21n, F.relation_code(r)) || False{}, sy(20n, F.relation_code(r), TF.off_k(cs, r, 20n, Nat.is_eq(F.relation_code(r), 20n), {==}, nin, in20)), Ox.or_false(Nat.is_eq(21n, F.relation_code(r)), False{}, sy(21n, F.relation_code(r), TF.off_k(cs, r, 21n, Nat.is_eq(F.relation_code(r), 21n), {==}, nin, in21)), {==})))

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {AL.af(PT, L0) == AL.af(t, L0) : Bool}, +in19: {Sub.nat_member(cs, 19n) == True{} : Bool}, +in20: {Sub.nat_member(cs, 20n) == True{} : Bool}, +in21: {Sub.nat_member(cs, 21n) == True{} : Bool}) -> {AL.af(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN), L0) == AL.af(T.Fact{r, o, s, v} <> t, L0) : Bool}:
  match IN:
    case True{}:
      %ih : {AL.afok(L0, T.Fact{r, o, s, v}) && AL.af(PT, L0) == AL.afok(L0, T.Fact{r, o, s, v}) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, Sub.nat_member(AL.AFC(), F.relation_code(r)), False{}, nm3(cs, r, ein, in19, in20, in21)) : {AL.af(PT, L0) == (Bool.not(_) || AL.reg(L0, o)) && AL.af(t, L0) : Bool}
      ih

def af_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +in19: {Sub.nat_member(cs, 19n) == True{} : Bool}, +in20: {Sub.nat_member(cs, 20n) == True{} : Bool}, +in21: {Sub.nat_member(cs, 21n) == True{} : Bool}) -> {AL.af(P.proj(cs, xs), L0) == AL.af(xs, L0) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ps_step(cs, r, o, s, v, P.proj(cs, t), t, L0, Sub.nat_member(cs, F.relation_code(r)), {==}, af_projS(cs, t, L0, in19, in20, in21), in19, in20, in21)

def af_sx(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(AL.AGC(), ys) == P.proj(AL.AGC(), xs) : List<&2, T.Fact>}, e: {AL.af(xs, xs) == True{} : Bool}) -> {AL.af(ys, xs) == True{} : Bool}:
  %af_projS(AL.AGC(), ys, xs, {==}, {==}, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(AL.AGC(), ys), P.proj(AL.AGC(), xs), fr) : {AL.af(_, xs) == True{} : Bool}
  %Equal.sym(Bool, AL.af(P.proj(AL.AGC(), xs), xs), AL.af(xs, xs), af_projS(AL.AGC(), xs, xs, {==}, {==}, {==})) : {_ == True{} : Bool}
  e

# Commands that leave agent facts alone keep the invariant.
def af_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +fr: {P.proj(AL.AGC(), ys) == P.proj(AL.AGC(), xs) : List<&2, T.Fact>}, e: {AL.AF(xs) == True{} : Bool}) -> {AL.AF(ys) == True{} : Bool}:
  af_L(AL.AGC(), ys, ys, xs, {==}, {==}, fr, af_sx(xs, ys, fr, e))
