import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/delegation.bend as D
import ../laws/intent-predicates.bend as IP
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ap-lib.bend as AP
import ./inv-rank.bend as IR
import ./lm-gw.bend as LG
import ./lm-role.bend as LR
import ./lm-role2.bend as LR2

# Roots an owner may scope to split into the kernel's two checks.
def rv_split(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +u: Nat, e: {IP.roots_valid(xs, u, ids) == True{} : Bool}) -> {D.scopes_valid(xs, ids) && D.scope_visibility(xs, u, ids) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +r <> +rest:
      +e2 = e
      +h3 = L.and_l(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), IP.roots_valid(xs, u, rest), e2)
      +ih = rv_split(rest, xs, u, L.and_r(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), IP.roots_valid(xs, u, rest), e2))
      Ox.and_true(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && D.scopes_valid(xs, rest), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r) && D.scope_visibility(xs, u, rest), Ox.and_true(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), D.scopes_valid(xs, rest), L.and_l(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), h3), L.and_l(D.scopes_valid(xs, rest), D.scope_visibility(xs, u, rest), ih)), Ox.and_true(V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), D.scope_visibility(xs, u, rest), L.and_r(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), h3), L.and_r(D.scopes_valid(xs, rest), D.scope_visibility(xs, u, rest), ih)))

def cv_xs(sc: Maybe<&2, List<&2, Nat>>, +xs: List<&2, T.Fact>, +u: Nat, +rank: Nat, c: {IP.ceiling_valid(xs, u, rank, sc) == True{} : Bool}) -> {D.ceiling_valid(xs, rank, sc) && D.ceiling_visible(xs, u, sc) == True{} : Bool}:
  match sc:
    case None{}:
      Ox.and_true(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), True{}, c, {==})
    case Some{+ids}:
      +c2 = c
      +sp = rv_split(ids, xs, u, L.and_r(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), IP.roots_valid(xs, u, ids), c2))
      Ox.and_true(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n) && D.scopes_valid(xs, ids), D.scope_visibility(xs, u, ids), Ox.and_true(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), D.scopes_valid(xs, ids), L.and_l(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), IP.roots_valid(xs, u, ids), c2), L.and_l(D.scopes_valid(xs, ids), D.scope_visibility(xs, u, ids), sp)), L.and_r(D.scopes_valid(xs, ids), D.scope_visibility(xs, u, ids), sp))

def kk(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +r: Nat, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, e: {(Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) == True{} : Bool}) -> {(Nat.is_eq(Tree.node_kind(ys, r), 2n) || Nat.is_eq(Tree.node_kind(ys, r), 3n)) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(ys, r), Tree.node_kind(xs, r), AP.kd_eq(ys, xs, r, frT)) : {(Nat.is_eq(_, 2n) || Nat.is_eq(_, 3n)) == True{} : Bool}
  e

# Scope roots stay valid and visible after unrelated facts are added.
def rv_ys(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +frA: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ir: {IR.IR(ys) == True{} : Bool}, e: {IP.roots_valid(xs, u, ids) == True{} : Bool}) -> {D.scopes_valid(ys, ids) && D.scope_visibility(ys, u, ids) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +r <> +rest:
      +e2 = e
      +h3 = L.and_l(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), IP.roots_valid(xs, u, rest), e2)
      +h2 = L.and_l(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), h3)
      +ih = rv_ys(rest, xs, ys, u, frG, fr14, frR, frT, len, frPR, frA, ir, L.and_r(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), IP.roots_valid(xs, u, rest), e2))
      Ox.and_true(Tree.alive(ys, r) && (Nat.is_eq(Tree.node_kind(ys, r), 2n) || Nat.is_eq(Tree.node_kind(ys, r), 3n)) && D.scopes_valid(ys, rest), V.visible(ys, T.Request{T.User{u}, 0n, None{}}, r) && D.scope_visibility(ys, u, rest), Ox.and_true(Tree.alive(ys, r) && (Nat.is_eq(Tree.node_kind(ys, r), 2n) || Nat.is_eq(Tree.node_kind(ys, r), 3n)), D.scopes_valid(ys, rest), Ox.and_true(Tree.alive(ys, r), Nat.is_eq(Tree.node_kind(ys, r), 2n) || Nat.is_eq(Tree.node_kind(ys, r), 3n), LR.alive_up(xs, ys, r, frT, len, L.and_l(Tree.alive(xs, r), (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), h2)), kk(xs, ys, r, frT, L.and_r(Tree.alive(xs, r), (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), h2))), L.and_l(D.scopes_valid(ys, rest), D.scope_visibility(ys, u, rest), ih)), Ox.and_true(V.visible(ys, T.Request{T.User{u}, 0n, None{}}, r), D.scope_visibility(ys, u, rest), LR2.vis_up(xs, ys, u, r, frG, fr14, frR, frT, len, frPR, frA, ir, L.and_r(Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)), V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r), h3)), L.and_r(D.scopes_valid(ys, rest), D.scope_visibility(ys, u, rest), ih)))

def cv_ys(sc: Maybe<&2, List<&2, Nat>>, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +rank: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +frA: {P.proj([2n], ys) == P.proj([2n], xs) : List<&2, T.Fact>}, +ir: {IR.IR(ys) == True{} : Bool}, c: {IP.ceiling_valid(xs, u, rank, sc) == True{} : Bool}) -> {D.ceiling_valid(ys, rank, sc) && D.ceiling_visible(ys, u, sc) == True{} : Bool}:
  match sc:
    case None{}:
      Ox.and_true(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), True{}, c, {==})
    case Some{+ids}:
      +c2 = c
      +sp = rv_ys(ids, xs, ys, u, frG, fr14, frR, frT, len, frPR, frA, ir, L.and_r(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), IP.roots_valid(xs, u, ids), c2))
      Ox.and_true(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n) && D.scopes_valid(ys, ids), D.scope_visibility(ys, u, ids), Ox.and_true(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), D.scopes_valid(ys, ids), L.and_l(Nat.is_ge(rank, 1n) && Nat.is_le(rank, 4n), IP.roots_valid(xs, u, ids), c2), L.and_l(D.scopes_valid(ys, ids), D.scope_visibility(ys, u, ids), sp)), L.and_r(D.scopes_valid(ys, ids), D.scope_visibility(ys, u, ids), sp))
