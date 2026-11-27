import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ni-lib.bend as NL
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PM
import ./ep-lib.bend as EL
import ./ep-mv2.bend as MV2

# Every fact keeps a finite chain in the new node projection.
def rb(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +G: Nat, +kr: {Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) == True{} : Bool}, +ntr: {Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 2n) == False{} : Bool}, +pr: {Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r) == d : Nat}, +ad: {Tree.alive_path(G, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), d) == True{} : Bool}, e: {EL.ep(scan, P.proj(TF.TC(), xs)) == True{} : Bool}) -> {EL.ep(scan, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rr, +o, +s, +v} <> +t:
      +e2 = e
      Ox.and_true(EL.epok(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{rr, o, s, v}), EL.ep(t, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), NL.om(Sub.nat_member(TF.TC(), F.relation_code(rr)), Tree.alive_path(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), P.proj(TF.TC(), xs), o), Tree.alive_path(1n+List.length(&2, T.Fact, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), o), L.and_l(EL.epok(P.proj(TF.TC(), xs), T.Fact{rr, o, s, v}), EL.ep(t, P.proj(TF.TC(), xs)), e2), x => PM.ph(Nat.add(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), G), List.length(&2, T.Fact, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), o, PN.cnt_len(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), MV2.tm(1n+List.length(&2, T.Fact, P.proj(TF.TC(), xs)), xs, rel, r, d, G, o, x, kr, ntr, pr, ad))), rb(t, xs, rel, r, d, G, kr, ntr, pr, ad, L.and_r(EL.epok(P.proj(TF.TC(), xs), T.Fact{rr, o, s, v}), EL.ep(t, P.proj(TF.TC(), xs)), e2)))

# A move keeps every chain finite.
def em(+xs: List<&2, T.Fact>, +rel: T.Relation, +r: Nat, +d: Nat, +G: Nat, +Q: Nat, +kr: {Nat.is_gt(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 0n) == True{} : Bool}, +ntr: {Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), 2n) == False{} : Bool}, +pr: {Tree.parent(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r) == d : Nat}, +ad: {Tree.alive_path(G, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), d) == True{} : Bool}, ar: {Tree.alive_path(Q, P.proj(TF.TC(), xs), r) == True{} : Bool}, e: {EL.EP(xs) == True{} : Bool}) -> {EL.EP(F.set_field(xs, rel, r, d, 0n)) == True{} : Bool}:
  Ox.and_true(EL.epok(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), T.Fact{rel, r, d, 0n}), EL.ep(F.drop_field(xs, rel, r), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), L.or_true_r2(Bool.not(Sub.nat_member(TF.TC(), F.relation_code(rel))), Tree.alive_path(1n+List.length(&2, T.Fact, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r), PM.ph(Nat.add(Q, G), List.length(&2, T.Fact, P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n)), r, PN.cnt_len(P.proj(TF.TC(), F.set_field(xs, rel, r, d, 0n))), MV2.tm(Q, xs, rel, r, d, G, r, ar, kr, ntr, pr, ad))), rb(F.drop_field(xs, rel, r), xs, rel, r, d, G, kr, ntr, pr, ad, EL.ep_df(xs, rel, r, P.proj(TF.TC(), xs), e)))

def kg(+L0: List<&2, T.Fact>, +r: Nat, k: Nat, kN: {Tree.node_kind(L0, r) == k : Nat}, kp: {Nat.is_gt(k, 0n) == True{} : Bool}) -> {Nat.is_gt(Tree.node_kind(L0, r), 0n) == True{} : Bool}:
  %Equal.sym(Nat, Tree.node_kind(L0, r), k, kN) : {Nat.is_gt(_, 0n) == True{} : Bool}
  kp

def nt(+L0: List<&2, T.Fact>, +r: Nat, k: Nat, kN: {Tree.node_kind(L0, r) == k : Nat}, rnz: {Nat.is_eq(r, 0n) == False{} : Bool}, k2: {Nat.is_eq(k, 2n) == False{} : Bool}) -> {Nat.is_eq(r, 0n) || Nat.is_eq(Tree.node_kind(L0, r), 2n) == False{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(r, 0n), False{}, rnz) : {_ || Nat.is_eq(Tree.node_kind(L0, r), 2n) == False{} : Bool}
  %Equal.sym(Nat, Tree.node_kind(L0, r), k, kN) : {False{} || Nat.is_eq(_, 2n) == False{} : Bool}
  k2
