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
import ./sv-al3.bend as AL3

def al_w4b(b: Bool, +m1: Nat, +f1: Nat, +qb1: Nat, +qa1: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +x: Nat, +eb: {Nat.is_eq(root, x) == b : Bool}, +an: {b || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(m1, xs, root, Tree.parent(xs, x)))(Unit{}) == True{} : Bool}, +ebx: {Tree.alive_path(1n+qb1, P.proj(TF.TC(), xs), x) == True{} : Bool}, +eax: {Tree.alive_path(1n+qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x) == True{} : Bool}, +adb: {Nat.is_ge(1n+f1, 2n+qb1) == True{} : Bool}, +ada: {Nat.is_ge(1n+f1, 2n+qa1) == True{} : Bool}, +fF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+f1) == True{} : Bool}, +mF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+m1) == True{} : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, ih: {Tree.ancestor(m1, xs, root, Tree.parent(xs, x)) == True{} : Bool} -> {Tree.alive_path(qb1, P.proj(TF.TC(), xs), Tree.parent(xs, x)) == True{} : Bool} -> {Tree.alive_path(qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), Tree.parent(xs, x)) == True{} : Bool} -> {Nat.is_ge(f1, 1n+qb1) == True{} : Bool} -> {Nat.is_ge(f1, 1n+qa1) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), f1) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), m1) == True{} : Bool} -> {Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, x)) == Tree.alive_path(f1, xs, Tree.parent(xs, x)) : Bool}) -> {Tree.alive_path(1n+f1, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(1n+f1, xs, x) : Bool}:
  match b:
    case True{}:
      +e = N.eq_of_is_eq(root, x, eb)
      %e : {Tree.alive_path(1n+f1, F.set_field(xs, rel, root, d, 0n), _) == Tree.alive_path(1n+f1, xs, _) : Bool}
      AL3.al_rt(f1, qb1, qa1, xs, rel, root, d, MV2.cp(1n+qb1, P.proj(TF.TC(), xs), x, root, Equal.sym(Nat, root, x, e), ebx), MV2.cp(1n+qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x, root, Equal.sym(Nat, root, x, e), eax), adb, ada, fF, kr, kr0, pd, nbd, rk, rp, ts, ald, alr)
    case False{}:
      +n0 = OP.pkt(Nat.is_eq(x, 0n), Tree.ancestor(m1, xs, root, Tree.parent(xs, x)), an)
      +n2 = OP.k2b(Nat.is_eq(Tree.node_kind(xs, x), 2n), xs, root, x, {==}, n0, rk, rp, ts, SA.anc_mono(1n+m1, 1n+List.length(&2, T.Fact, xs), xs, root, x, mF, L.or_true_r2(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(m1, xs, root, Tree.parent(xs, x)))(Unit{}), an)))
      +ne2 = MV2.nes(x, root, eb)
      %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), x), Tree.node_kind(xs, x), MO.kd_off(xs, rel, root, d, x, eb, ne2)) : {(Nat.is_gt(_, 0n) && Bool.not(F.flag(F.set_field(xs, rel, root, d, 0n), T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(_, 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, x)))(Unit{}) : Bool}
      %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.Tombstone{}, x), F.flag(xs, T.Tombstone{}, x), FR.hs_off(xs, rel, root, d, T.Tombstone{}, x, 0n, 0n, FR.nc(rel, 13n, kr, {==}, {==}), FR.ncr(rel, 13n, kr, {==}, {==}))) : {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(_)) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, x)))(Unit{}) : Bool}
      %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, eb, ne2)) : {(Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == (Nat.is_gt(Tree.node_kind(xs, x), 0n) && Bool.not(F.flag(xs, T.Tombstone{}, x))) && Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), u => True{}, u => Tree.alive_path(f1, xs, Tree.parent(xs, x)))(Unit{}) : Bool}
      AL1.aq(Nat.is_gt(Tree.node_kind(xs, x), 0n), F.flag(xs, T.Tombstone{}, x), Nat.is_eq(x, 0n) || Nat.is_eq(Tree.node_kind(xs, x), 2n), Tree.alive_path(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, x)), Tree.alive_path(f1, xs, Tree.parent(xs, x)), c => ih(OP.pkx(Nat.is_eq(x, 0n), Tree.ancestor(m1, xs, root, Tree.parent(xs, x)), an), SA.nt_step(xs, x, qb1, ebx, n0, n2), MV2.cp(qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, eb, ne2), SA.nt_step(F.set_field(xs, rel, root, d, 0n), x, qa1, eax, n0, WC.k2t(F.set_field(xs, rel, root, d, 0n), xs, x, MO.kd_off(xs, rel, root, d, x, eb, ne2), n2))), adb, ada, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+f1, f1, fF, RI.ge_s1(f1)), N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+m1, m1, mF, RI.ge_s1(m1))))

# Beneath the moved node liveness is unchanged.
def al_w4(m: Nat, f: Nat, qb: Nat, qa: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +x: Nat, an: {Tree.ancestor(m, xs, root, x) == True{} : Bool}, ebx: {Tree.alive_path(qb, P.proj(TF.TC(), xs), x) == True{} : Bool}, eax: {Tree.alive_path(qa, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x) == True{} : Bool}, adb: {Nat.is_ge(f, 1n+qb) == True{} : Bool}, ada: {Nat.is_ge(f, 1n+qa) == True{} : Bool}, fF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), f) == True{} : Bool}, mF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), m) == True{} : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ald: {Tree.alive(xs, d) == True{} : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}) -> {Tree.alive_path(f, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(f, xs, x) : Bool}:
  match m f qb qa:
    case 0n _ _ _:
      L.absurd_ft({Tree.alive_path(f, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(f, xs, x) : Bool}, an)
    case 1n+m1 0n _ _:
      L.absurd_ft({Tree.alive_path(0n, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(0n, xs, x) : Bool}, adb)
    case 1n+m1 1n+f1 0n _:
      L.absurd_ft({Tree.alive_path(1n+f1, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(1n+f1, xs, x) : Bool}, ebx)
    case 1n+m1 1n+f1 1n+qb1 0n:
      L.absurd_ft({Tree.alive_path(1n+f1, F.set_field(xs, rel, root, d, 0n), x) == Tree.alive_path(1n+f1, xs, x) : Bool}, eax)
    case 1n+(+m1) 1n+(+f1) 1n+(+qb1) 1n+(+qa1):
      al_w4b(Nat.is_eq(root, x), m1, f1, qb1, qa1, xs, rel, root, d, x, {==}, an, ebx, eax, adb, ada, fF, mF, kr, kr0, pd, nbd, rk, rp, ts, ald, alr, y1 => y2 => y3 => y4 => y5 => y6 => y7 => al_w4(m1, f1, qb1, qa1, xs, rel, root, d, Tree.parent(xs, x), y1, y2, y3, y4, y5, y6, y7, kr, kr0, pd, nbd, rk, rp, ts, ald, alr))
