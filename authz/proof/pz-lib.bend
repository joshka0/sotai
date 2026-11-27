import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF

# Every folder and page names a nonzero parent.
def zok(h: T.Fact) -> Bool:
  match h:
    case T.Fact{+r, o, +s, v}:
      Bool.not(Nat.is_eq(F.relation_code(r), 11n) || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(Nat.is_eq(s, 0n))

def allz(xs: List<&2, T.Fact>) -> Bool:
  match xs:
    case Nil{}:
      True{}
    case +h <> t:
      zok(h) && allz(t)

def z_fp(+h: T.Fact, -D: List<&2, T.Fact>, K: Bool, eh: {zok(h) == True{} : Bool}, ed: {allz(D) == True{} : Bool}) -> {allz(List.filter.put(T.Fact, h, D, K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(zok(h), allz(D), eh, ed)
    case False{}:
      ed

def z_rm(xs: List<&2, T.Fact>, +g: T.Fact, e: {allz(xs) == True{} : Bool}) -> {allz(F.remove(xs, g)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      z_fp(h, F.remove(t, g), Bool.not(F.fact_eq(h, g)), L.and_l(zok(h), allz(t), e2), z_rm(t, g, L.and_r(zok(h), allz(t), e2)))

def z_put(+xs: List<&2, T.Fact>, +f: T.Fact, ef: {zok(f) == True{} : Bool}, +e: {allz(xs) == True{} : Bool}) -> {allz(F.put(xs, f)) == True{} : Bool}:
  Ox.and_true(zok(f), allz(F.remove(xs, f)), ef, z_rm(xs, f, e))

def z_df(xs: List<&2, T.Fact>, +rel: T.Relation, +id: Nat, e: {allz(xs) == True{} : Bool}) -> {allz(F.drop_field(xs, rel, id)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      z_fp(T.Fact{r, o, s, v}, F.drop_field(t, rel, id), Bool.not(F.same_relation(r, rel) && Nat.is_eq(o, id)), L.and_l(zok(T.Fact{r, o, s, v}), allz(t), e2), z_df(t, rel, id, L.and_r(zok(T.Fact{r, o, s, v}), allz(t), e2)))

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {allz(PT) == allz(t) : Bool}, +in11: {Sub.nat_member(cs, 11n) == True{} : Bool}, +in12: {Sub.nat_member(cs, 12n) == True{} : Bool}) -> {allz(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN)) == allz(T.Fact{r, o, s, v} <> t) : Bool}:
  match IN:
    case True{}:
      %ih : {zok(T.Fact{r, o, s, v}) && allz(PT) == zok(T.Fact{r, o, s, v}) && _ : Bool}
      {==}
    case False{}:
      +ein2 = ein
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 11n), False{}, TF.off_k(cs, r, 11n, Nat.is_eq(F.relation_code(r), 11n), {==}, ein2, in11)) : {allz(PT) == (Bool.not(_ || Nat.is_eq(F.relation_code(r), 12n)) || Bool.not(Nat.is_eq(s, 0n))) && allz(t) : Bool}
      %Equal.sym(Bool, Nat.is_eq(F.relation_code(r), 12n), False{}, TF.off_k(cs, r, 12n, Nat.is_eq(F.relation_code(r), 12n), {==}, ein2, in12)) : {allz(PT) == (Bool.not(False{} || _) || Bool.not(Nat.is_eq(s, 0n))) && allz(t) : Bool}
      ih

def z_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +in11: {Sub.nat_member(cs, 11n) == True{} : Bool}, +in12: {Sub.nat_member(cs, 12n) == True{} : Bool}) -> {allz(P.proj(cs, xs)) == allz(xs) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ps_step(cs, r, o, s, v, P.proj(cs, t), t, Sub.nat_member(cs, F.relation_code(r)), {==}, z_projS(cs, t, in11, in12), in11, in12)

def z_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, fr: {P.proj([11n, 12n], ys) == P.proj([11n, 12n], xs) : List<&2, T.Fact>}, e: {allz(xs) == True{} : Bool}) -> {allz(ys) == True{} : Bool}:
  %z_projS([11n, 12n], ys, {==}, {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj([11n, 12n], ys), P.proj([11n, 12n], xs), fr) : {allz(_) == True{} : Bool}
  %Equal.sym(Bool, allz(P.proj([11n, 12n], xs)), allz(xs), z_projS([11n, 12n], xs, {==}, {==})) : {_ == True{} : Bool}
  e

def pvb(b: Bool, page: Bool, +xs: List<&2, T.Fact>, +p: Nat, eb: {Nat.is_eq(p, 0n) == b : Bool}, e: {Tree.alive(xs, p) && (Nat.is_eq(Bool.pick(Nat, b, 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, p)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, p)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, p)), 4n, 0n)))), 2n) || Nat.is_eq(Bool.pick(Nat, b, 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, p)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, p)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, p)), 4n, 0n)))), 3n) || (page && Nat.is_eq(Bool.pick(Nat, b, 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, p)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, p)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, p)), 4n, 0n)))), 4n))) == True{} : Bool}) -> {b == False{} : Bool}:
  match b page:
    case True{} True{}:
      L.absurd_ft({True{} == False{} : Bool}, L.and_r(Tree.alive(xs, p), False{}, e))
    case True{} False{}:
      L.absurd_ft({True{} == False{} : Bool}, L.and_r(Tree.alive(xs, p), False{}, e))
    case False{} _:
      {==}

# A valid parent is never the instance id.
def pv_nz(+xs: List<&2, T.Fact>, +p: Nat, page: Bool, e: {Tree.parent_valid(xs, p, page) == True{} : Bool}) -> {Nat.is_eq(p, 0n) == False{} : Bool}:
  pvb(Nat.is_eq(p, 0n), page, xs, p, {==}, e)
