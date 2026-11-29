import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/exposure.bend as Ex
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./ts-lib.bend as TS
import ./ep-lib.bend as EL
import ./sv-as4.bend as AS4

def ncc(a: Bool, c: Bool) -> {(a && Bool.not(c)) && c == False{} : Bool}:
  match a c:
    case True{} True{}:
      {==}
    case True{} False{}:
      {==}
    case False{} _:
      {==}

def gn_u(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Ex.gains_nodes(ids, xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.User{u}, now, link}, root) == False{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +r <> +rest:
      %Equal.sym(Bool, V.can(F.set_field(xs, rel, root, d, 0n), T.Request{T.User{u}, now, link}, T.Read{}, r), V.can(xs, T.Request{T.User{u}, now, link}, T.Read{}, r), AS4.can_u(xs, rel, root, d, S, u, now, link, r, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx)) : {(((Tree.alive(xs, r) && Tree.beneath(xs, root, r)) && Bool.not(V.can(xs, T.Request{T.User{u}, now, link}, T.Read{}, r))) && _) || Ex.gains_nodes(rest, xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.User{u}, now, link}, root) == False{} : Bool}
      Ox.or_false(((Tree.alive(xs, r) && Tree.beneath(xs, root, r)) && Bool.not(V.can(xs, T.Request{T.User{u}, now, link}, T.Read{}, r))) && V.can(xs, T.Request{T.User{u}, now, link}, T.Read{}, r), Ex.gains_nodes(rest, xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.User{u}, now, link}, root), ncc(Tree.alive(xs, r) && Tree.beneath(xs, root, r), V.can(xs, T.Request{T.User{u}, now, link}, T.Read{}, r)), gn_u(rest, xs, rel, root, d, S, u, now, link, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx))

def gn_a(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +now: Nat, +link: Maybe<&2, Nat>, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Ex.gains_nodes(ids, xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.Anonymous{}, now, link}, root) == False{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +r <> +rest:
      %Equal.sym(Bool, V.can(F.set_field(xs, rel, root, d, 0n), T.Request{T.Anonymous{}, now, link}, T.Read{}, r), V.can(xs, T.Request{T.Anonymous{}, now, link}, T.Read{}, r), AS4.can_a(xs, rel, root, d, S, now, link, r, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx)) : {(((Tree.alive(xs, r) && Tree.beneath(xs, root, r)) && Bool.not(V.can(xs, T.Request{T.Anonymous{}, now, link}, T.Read{}, r))) && _) || Ex.gains_nodes(rest, xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.Anonymous{}, now, link}, root) == False{} : Bool}
      Ox.or_false(((Tree.alive(xs, r) && Tree.beneath(xs, root, r)) && Bool.not(V.can(xs, T.Request{T.Anonymous{}, now, link}, T.Read{}, r))) && V.can(xs, T.Request{T.Anonymous{}, now, link}, T.Read{}, r), Ex.gains_nodes(rest, xs, F.set_field(xs, rel, root, d, 0n), T.Request{T.Anonymous{}, now, link}, root), ncc(Tree.alive(xs, r) && Tree.beneath(xs, root, r), V.can(xs, T.Request{T.Anonymous{}, now, link}, T.Read{}, r)), gn_a(rest, xs, rel, root, d, S, now, link, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx))
