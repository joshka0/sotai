import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./rc-inh.bend as RI
import ./ap-lib2.bend as AP2
import ./ad-lib.bend as AL
import ./mw-off.bend as MO
import ./mw-chain.bend as MCh
import ./ep-mv2.bend as MV2
import ./sv-fr.bend as FR
import ./sv-anc.bend as SA
import ./sv-op.bend as OP
import ./sv-wc.bend as WC
import ./sv-al.bend as AL1

# At the moved node both parents are live.
def al_rt(+f1: Nat, +qb1: Nat, +qa1: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, eb: {Tree.alive_path(1n+qb1, P.proj(TF.TC(), xs), root) == True{} : Bool}, ea: {Tree.alive_path(1n+qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), root) == True{} : Bool}, +adb: {Nat.is_ge(1n+f1, 2n+qb1) == True{} : Bool}, +ada: {Nat.is_ge(1n+f1, 2n+qa1) == True{} : Bool}, +fF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+f1) == True{} : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}) -> {Tree.alive_path(1n+f1, F.set_field(xs, rel, root, d, 0n), root) == Tree.alive_path(1n+f1, xs, root) : Bool}:
  +rnz = AL.gz_ne(root, rp)
  +k2r = WC.rk2(xs, root, rk)
  +gq = N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+f1, qa1, fF, N.ge_trans(1n+f1, 2n+qa1, qa1, ada, WC.ge2(qa1)))
  +apd = SA.av_rev(qa1, xs, rel, root, d, d, MV2.cp(qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), Tree.parent(F.set_field(xs, rel, root, d, 0n), root), d, pd, SA.nt_step(F.set_field(xs, rel, root, d, 0n), root, qa1, ea, rnz, WC.k2t(F.set_field(xs, rel, root, d, 0n), xs, root, kr0, k2r))), SA.anc_low(qa1, 1n+List.length(&2, T.Fact, xs), xs, root, d, gq, nbd))
  +axd = AP2.ap_mono(qa1, f1, xs, d, N.ge_trans(f1, 1n+qa1, qa1, ada, RI.ge_s1(qa1)), AL1.aln(qa1, 1n+List.length(&2, T.Fact, xs), xs, d, ald, apd))
  +ayd = MV2.tb(Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), d), Tree.alive_path(f1, xs, d), True{}, AL1.al_w2(f1, xs, rel, root, d, d, kr, SA.anc_low(f1, 1n+List.length(&2, T.Fact, xs), xs, root, d, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+f1, f1, fF, RI.ge_s1(f1)), nbd)), axd)
  +alp = MCh.pk3(Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), Tree.alive_path(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, root)), Ox.or_false(Nat.is_eq(root, 0n), Nat.is_eq(Tree.node_kind(xs, root), 2n), rnz, k2r), L.and_r(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root)), Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, root)))(Unit{}), alr))
  +axp = AP2.ap_mono(qb1, f1, xs, Tree.parent(xs, root), N.ge_trans(f1, 1n+qb1, qb1, adb, RI.ge_s1(qb1)), AL1.aln(qb1, List.length(&2, T.Fact, xs), xs, Tree.parent(xs, root), alp, SA.nt_step(xs, root, qb1, eb, rnz, k2r)))
  %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root), Tree.node_kind(xs, root), kr0) : {(Nat.is_gt(_, 0n) && Bool.not(F.flag(F.set_field(xs, rel, root, d, 0n), T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), root)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, root)))(Unit{}) : Bool}
  %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.Tombstone{}, root), F.flag(xs, T.Tombstone{}, root), FR.hs_off(xs, rel, root, d, T.Tombstone{}, root, 0n, 0n, FR.nc(rel, 13n, kr, {==}, {==}), FR.ncr(rel, 13n, kr, {==}, {==}))) : {(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), root)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, root)))(Unit{}) : Bool}
  %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), root), d, pd) : {(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, Nat.is_eq(root, 0n) || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, root)))(Unit{}) : Bool}
  %Equal.sym(Bool, Nat.is_eq(root, 0n), False{}, rnz) : {(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, _ || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), d))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, _ || Nat.is_eq(Tree.node_kind(xs, root), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, root)))(Unit{}) : Bool}
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, root), 2n), False{}, k2r) : {(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, False{} || _, u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), d))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Bool.pick(Unit -> Bool, False{} || _, u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, root)))(Unit{}) : Bool}
  %Equal.sym(Bool, Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), d), True{}, ayd) : {(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && _ == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && Tree.alive_path(f1, xs, Tree.parent(xs, root)) : Bool}
  %Equal.sym(Bool, Tree.alive_path(f1, xs, Tree.parent(xs, root)), True{}, axp) : {(Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && True{} == (Nat.is_gt(Tree.node_kind(xs, root), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, root))) && _ : Bool}
  {==}
