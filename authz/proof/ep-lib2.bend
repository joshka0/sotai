import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./uk-frame.bend as UFr
import ./ep-lib.bend as EL

def an(k0: Bool, t: Bool, c: Bool, -A: Bool, -B: Bool, e: {(k0 && Bool.not(t)) && Bool.pick(Unit -> Bool, c, u => True{}, u => A)(Unit{}) == True{} : Bool}, f: {A == True{} : Bool} -> {B == True{} : Bool}) -> {(k0 && Bool.not(False{})) && Bool.pick(Unit -> Bool, c, u => True{}, u => B)(Unit{}) == True{} : Bool}:
  match k0 t c:
    case True{} False{} True{}:
      {==}
    case True{} False{} False{}:
      f(e)
    case True{} True{} _:
      L.absurd_ft({Bool.pick(Unit -> Bool, c, u => True{}, u => B)(Unit{}) == True{} : Bool}, e)
    case False{} _ _:
      L.absurd_ft({False{} == True{} : Bool}, e)

# A chain that ends in the state ends in its node projection.
def ap_N(f: Nat, +xs: List<&2, T.Fact>, +x: Nat, e: {Tree.alive_path(f, xs, x) == True{} : Bool}) -> {Tree.alive_path(f, P.proj(TF.TC(), xs), x) == True{} : Bool}:
  match f:
    case 0n:
      e
    case 1n+(+p):
      %Equal.sym(Nat, Tree.node_kind(P.proj(TF.TC(), xs), x), Tree.node_kind(xs, x), EL.kdn(xs, x)) : {(Nat.is_gt(_, 0n) && Bool.not(F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, x, 0n, 0n}))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), x)))(Unit{}) == True{} : Bool}
      %Equal.sym(Bool, F.has(P.proj(TF.TC(), xs), T.Fact{T.Tombstone{}, x, 0n, 0n}), False{}, EL.tbn(xs, x)) : {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(P.proj(TF.TC(), xs), x)))(Unit{}) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(P.proj(TF.TC(), xs), x), Tree.parent(xs, x), EL.pan(xs, x)) : {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(False{})) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(p, P.proj(TF.TC(), xs), _))(Unit{}) == True{} : Bool}
      an(Nat.is_gt(Tree.node_kind(xs, x), 0n), F.has(xs, T.Fact{T.Tombstone{}, x, 0n, 0n}), Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), Tree.alive_path(p, xs, Tree.parent(xs, x)), Tree.alive_path(p, P.proj(TF.TC(), xs), Tree.parent(xs, x)), e, y => ap_N(p, xs, Tree.parent(xs, x), y))

def ps_step(+cs: List<&2, Nat>, +r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -PT: List<&2, T.Fact>, -t: List<&2, T.Fact>, +N0: List<&2, T.Fact>, IN: Bool, ein: {Sub.nat_member(cs, F.relation_code(r)) == IN : Bool}, ih: {EL.ep(PT, N0) == EL.ep(t, N0) : Bool}, +inc: {UFr.subn(TF.TC(), cs) == True{} : Bool}) -> {EL.ep(List.filter.put(T.Fact, T.Fact{r, o, s, v}, PT, IN), N0) == EL.ep(T.Fact{r, o, s, v} <> t, N0) : Bool}:
  match IN:
    case True{}:
      %ih : {EL.epok(N0, T.Fact{r, o, s, v}) && EL.ep(PT, N0) == EL.epok(N0, T.Fact{r, o, s, v}) && _ : Bool}
      {==}
    case False{}:
      %Equal.sym(Bool, Sub.nat_member(TF.TC(), F.relation_code(r)), False{}, UFr.nm_sub(TF.TC(), cs, r, ein, inc)) : {EL.ep(PT, N0) == (Bool.not(_) || Tree.alive_path(1n+List.length(&2, T.Fact, N0), N0, o)) && EL.ep(t, N0) : Bool}
      ih

def ep_projS(+cs: List<&2, Nat>, xs: List<&2, T.Fact>, +N0: List<&2, T.Fact>, +inc: {UFr.subn(TF.TC(), cs) == True{} : Bool}) -> {EL.ep(P.proj(cs, xs), N0) == EL.ep(xs, N0) : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      ps_step(cs, r, o, s, v, P.proj(cs, t), t, N0, Sub.nat_member(cs, F.relation_code(r)), {==}, ep_projS(cs, t, N0, inc), inc)

# Commands that leave node facts alone keep the invariant.
def ep_frame(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +fr: {P.proj(TF.TC(), ys) == P.proj(TF.TC(), xs) : List<&2, T.Fact>}, e: {EL.EP(xs) == True{} : Bool}) -> {EL.EP(ys) == True{} : Bool}:
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), ys), P.proj(TF.TC(), xs), fr) : {EL.ep(ys, _) == True{} : Bool}
  %ep_projS(TF.TC(), ys, P.proj(TF.TC(), xs), {==}) : {_ == True{} : Bool}
  %Equal.sym(List<&2, T.Fact>, P.proj(TF.TC(), ys), P.proj(TF.TC(), xs), fr) : {EL.ep(_, P.proj(TF.TC(), xs)) == True{} : Bool}
  %Equal.sym(Bool, EL.ep(P.proj(TF.TC(), xs), P.proj(TF.TC(), xs)), EL.ep(xs, P.proj(TF.TC(), xs)), ep_projS(TF.TC(), xs, P.proj(TF.TC(), xs), {==})) : {_ == True{} : Bool}
  e
