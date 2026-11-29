import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./ad-lib.bend as AL
import ./lc-shape.bend as LS
import ./ph-cnt.bend as PN
import ./ph-main2.bend as PM
import ./ep-lib.bend as EL
import ./sa-pz.bend as SZ
import ./sa-ep.bend as SE
import ./sv-fr.bend as FR
import ./sv-bnd.bend as SB
import ./sv-al.bend as AL1
import ./sv-al2.bend as AL2
import ./sv-so.bend as SO1
import ./sv-so2.bend as SO2
import ./svw-inh1.bend as WI1
import ./svw-inh2.bend as WI2
import ./svw-pub1.bend as WP1
import ./svw-pub2.bend as WP2
import ./svw-lnk1.bend as WL1
import ./svw-lnk2.bend as WL2

import ./sv-as0.bend as B0

def inh_b(b: Bool, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +u: Nat, +x: Nat, +e: {Tree.beneath(xs, root, x) == b : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Roles.inherited(1n+List.length(&2, T.Fact, xs), F.set_field(xs, rel, root, d, 0n), u, x) == Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, x) : Nat}:
  match b:
    case True{}:
      +kx = SB.bk(1n+List.length(&2, T.Fact, xs), xs, root, x, e, rk, AL.gz_ne(root, rp))
      WI2.inh_w4(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, xs), 1n+PN.cnt(P.proj(TF.TC(), xs)), 1n+PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n))), xs, rel, root, d, u, S, x, e, B0.ebx_of(xs, x, ep1, kx), B0.eax_of(xs, rel, root, d, x, kr0, ep2, kx), B0.adb_of(xs, S, sx), B0.ada_of(xs, rel, root, d, S, kr, ln, sx), LS.ge_refl(1n+List.length(&2, T.Fact, xs)), LS.ge_refl(1n+List.length(&2, T.Fact, xs)), kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt)
    case False{}:
      WI1.inh_w2(1n+List.length(&2, T.Fact, xs), xs, rel, root, d, u, x, kr, e)

def inh_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +u: Nat, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Roles.inherited(1n+List.length(&2, T.Fact, xs), F.set_field(xs, rel, root, d, 0n), u, x) == Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, x) : Nat}:
  inh_b(Tree.beneath(xs, root, x), xs, rel, root, d, S, u, x, {==}, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx)

def pub_b(b: Bool, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +x: Nat, +e: {Tree.beneath(xs, root, x) == b : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Anon.public_path(1n+List.length(&2, T.Fact, xs), F.set_field(xs, rel, root, d, 0n), x) == Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, x) : Bool}:
  match b:
    case True{}:
      +kx = SB.bk(1n+List.length(&2, T.Fact, xs), xs, root, x, e, rk, AL.gz_ne(root, rp))
      WP2.pub_w4(1n+List.length(&2, T.Fact, xs), 1n+List.length(&2, T.Fact, xs), 1n+PN.cnt(P.proj(TF.TC(), xs)), 1n+PN.cnt(P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n))), xs, rel, root, d, S, x, e, B0.ebx_of(xs, x, ep1, kx), B0.eax_of(xs, rel, root, d, x, kr0, ep2, kx), B0.adb_of(xs, S, sx), B0.ada_of(xs, rel, root, d, S, kr, ln, sx), LS.ge_refl(1n+List.length(&2, T.Fact, xs)), LS.ge_refl(1n+List.length(&2, T.Fact, xs)), kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt)
    case False{}:
      WP1.pub_w2(1n+List.length(&2, T.Fact, xs), xs, rel, root, d, x, kr, e)

def pub_eq(+xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +ep2: {EL.EP(F.set_field(xs, rel, root, d, 0n)) == True{} : Bool}, +ln: {List.length(&2, T.Fact, F.set_field(xs, rel, root, d, 0n)) == List.length(&2, T.Fact, xs) : Nat}, +sx: {F.exists(F.field(xs, T.Space{}, S)) == True{} : Bool}) -> {Anon.public_path(1n+List.length(&2, T.Fact, xs), F.set_field(xs, rel, root, d, 0n), x) == Anon.public_path(1n+List.length(&2, T.Fact, xs), xs, x) : Bool}:
  pub_b(Tree.beneath(xs, root, x), xs, rel, root, d, S, x, {==}, kr, kr0, pd, nbd, sd, sr, rk, rp, kS, ts, nt, ald, alr, ep1, ep2, ln, sx)
