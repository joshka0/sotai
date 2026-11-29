import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ni-lib2.bend as NL2
import ./directory.bend as DIR
import ./ts-lib.bend as TS

def TC() -> List<&2, Nat>:
  [10n, 11n, 12n]

def ok_L(+cs: List<&2, Nat>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, h: T.Fact, +in10: {Sub.nat_member(cs, 10n) == True{} : Bool}, fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}) -> {TS.tsok(L1, h) == TS.tsok(L2, h) : Bool}:
  match h:
    case T.Fact{+r, +o, +s, +v}:
      %TS.field_proj(cs, L1, T.Space{}, o, in10) : {Bool.not(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(_)) == TS.tsok(L2, T.Fact{r, o, s, v}) : Bool}
      %Equal.sym(List<&2, T.Fact>, P.proj(cs, L1), P.proj(cs, L2), fr) : {Bool.not(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(F.field(_, T.Space{}, o))) == TS.tsok(L2, T.Fact{r, o, s, v}) : Bool}
      %Equal.sym(Maybe<&2, Nat>, F.field(P.proj(cs, L2), T.Space{}, o), F.field(L2, T.Space{}, o), TS.field_proj(cs, L2, T.Space{}, o, in10)) : {Bool.not(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(_)) == TS.tsok(L2, T.Fact{r, o, s, v}) : Bool}
      {==}

# Only space facts of L matter.
def ts_L(+cs: List<&2, Nat>, scan: List<&2, T.Fact>, +L1: List<&2, T.Fact>, +L2: List<&2, T.Fact>, +in10: {Sub.nat_member(cs, 10n) == True{} : Bool}, +fr: {P.proj(cs, L1) == P.proj(cs, L2) : List<&2, T.Fact>}, e: {TS.ts(scan, L2) == True{} : Bool}) -> {TS.ts(scan, L1) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      %Equal.sym(Bool, TS.tsok(L1, h), TS.tsok(L2, h), ok_L(cs, L1, L2, h, in10, fr)) : {_ && TS.ts(t, L1) == True{} : Bool}
      Ox.and_true(TS.tsok(L2, h), TS.ts(t, L1), L.and_l(TS.tsok(L2, h), TS.ts(t, L2), e2), ts_L(cs, t, L1, L2, in10, fr, L.and_r(TS.tsok(L2, h), TS.ts(t, L2), e2)))

def off_k(+cs: List<&2, Nat>, +r: T.Relation, +k: Nat, b: Bool, eb: {Nat.is_eq(F.relation_code(r), k) == b : Bool}, nin: {Sub.nat_member(cs, F.relation_code(r)) == False{} : Bool}, ink: {Sub.nat_member(cs, k) == True{} : Bool}) -> {Nat.is_eq(F.relation_code(r), k) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({Nat.is_eq(F.relation_code(r), k) == False{} : Bool}, Sub.nat_member(cs, F.relation_code(r)), NL2.nm_t(cs, F.relation_code(r), k, N.eq_of_is_eq(F.relation_code(r), k, eb), ink), nin)
    case False{}:
      eb

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {TS.ts(PT, L0) == TS.ts(t, L0) : Bool}, +in11: {Sub.nat_member(cs, 11n) == True{} : Bool}, +in12: {Sub.nat_member(cs, 12n) == True{} : Bool}) -> {TS.ts(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN), L0) == TS.ts(T.Fact{r, o, s, v} <> t, L0) : Bool}:
  match IN:
    case True{}:
      %ih : {TS.tsok(L0, T.Fact{r, o, s, v}) && TS.ts(PT, L0) == TS.tsok(L0, T.Fact{r, o, s, v}) && _ : Bool}
      {==}
    case False{}:
      +ein2 = ein
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 11n), False{}, off_k(cs, r, 11n, Nat.is_eq(F.relation_code(r), 11n), {==}, ein2, in11)) : {TS.ts(PT, L0) == (Bool.not(_ || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(F.exists(F.field(L0, T.Space{}, o)))) && TS.ts(t, L0) : Bool}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 12n), False{}, off_k(cs, r, 12n, Nat.is_eq(F.relation_code(r), 12n), {==}, ein2, in12)) : {TS.ts(PT, L0) == (Bool.not(False{} || _) || Bool.not(F.exists(F.field(L0, T.Space{}, o)))) && TS.ts(t, L0) : Bool}
      ih

def ts_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +in11: {Sub.nat_member(cs, 11n) == True{} : Bool}, +in12: {Sub.nat_member(cs, 12n) == True{} : Bool}) -> {TS.ts(P.proj(cs, xs), L0) == TS.ts(xs, L0) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ps_step(cs, r, o, s, v, P.proj(cs, t), t, L0, Sub.nat_member(cs, F.relation_code(r)), {==}, ts_projS(cs, t, L0, in11, in12), in11, in12)

def ts_sx(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj(TC(), ys) == P.proj(TC(), xs) : List<&2, T.Fact>}, e: {TS.ts(xs, xs) == True{} : Bool}) -> {TS.ts(ys, xs) == True{} : Bool}:
  %ts_projS(TC(), ys, xs, {==}, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(TC(), ys), P.proj(TC(), xs), fr) : {TS.ts(_, xs) == True{} : Bool}
  %Equal.sym(Bool, TS.ts(P.proj(TC(), xs), xs), TS.ts(xs, xs), ts_projS(TC(), xs, xs, {==}, {==})) : {_ == True{} : Bool}
  e

# Commands that leave space, folder and page facts alone keep the invariant.
def ts_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +fr: {P.proj(TC(), ys) == P.proj(TC(), xs) : List<&2, T.Fact>}, e: {TS.ts(xs, xs) == True{} : Bool}) -> {TS.ts(ys, ys) == True{} : Bool}:
  ts_L(TC(), ys, ys, xs, {==}, fr, ts_sx(xs, ys, fr, e))
