import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./rc-inh.bend as RI
import ./ad-lib.bend as AL
import ./sm-lib.bend as SM
import ./mw-off.bend as MO
import ./ep-mv2.bend as MV2
import ./sa-ch.bend as SC
import ./sv-anc.bend as SA
import ./sv-op.bend as OP
import ./sv-wc.bend as WC
import ./sv-so.bend as SO1

# At the moved node both parents lead to the same space.
def so_rt(+f1: Nat, +qb1: Nat, +qa1: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, eb: {Tree.alive_path(1n+qb1, P.proj(TF.TC(), xs), root) == True{} : Bool}, ea: {Tree.alive_path(1n+qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), root) == True{} : Bool}, +adb: {Nat.is_ge(1n+f1, 2n+qb1) == True{} : Bool}, +ada: {Nat.is_ge(1n+f1, 2n+qa1) == True{} : Bool}, +fF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+f1) == True{} : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.space_of(1n+f1, F.set_field(xs, rel, root, d, 0n), root) == Tree.space_of(1n+f1, xs, root) : Nat}:
  +rnz = AL.gz_ne(root, rp)
  +k2r = WC.rk2(xs, root, rk)
  +gq = N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+f1, qa1, fF, N.ge_trans(1n+f1, 2n+qa1, qa1, ada, WC.ge2(qa1)))
  +apd = SA.av_rev(qa1, xs, rel, root, d, d, MV2.cp(qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), Tree.parent(F.set_field(xs, rel, root, d, 0n), root), d, pd, SA.nt_step(F.set_field(xs, rel, root, d, 0n), root, qa1, ea, rnz, WC.k2t(F.set_field(xs, rel, root, d, 0n), xs, root, kr0, k2r))), SA.anc_low(qa1, 1n+List.length(&2, T.Fact, xs), xs, root, d, gq, nbd))
  +apr = SA.nt_step(xs, root, qb1, eb, rnz, k2r)
  %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root), Tree.node_kind(xs, root), kr0) : {Bool.pick(Unit -> Nat, Nat.is_eq(_, 2n) || Nat.is_eq(root, 0n), u => root, u => Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), root)))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, root), 2n) || Nat.is_eq(root, 0n), u => root, u => Tree.space_of(f1, xs, Tree.parent(xs, root)))(Unit{}) : Nat}
  %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), root), d, pd) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, root), 2n) || Nat.is_eq(root, 0n), u => root, u => Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, root), 2n) || Nat.is_eq(root, 0n), u => root, u => Tree.space_of(f1, xs, Tree.parent(xs, root)))(Unit{}) : Nat}
  %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, root), 2n), False{}, k2r) : {Bool.pick(Unit -> Nat, _ || Nat.is_eq(root, 0n), u => root, u => Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), d))(Unit{}) == Bool.pick(Unit -> Nat, _ || Nat.is_eq(root, 0n), u => root, u => Tree.space_of(f1, xs, Tree.parent(xs, root)))(Unit{}) : Nat}
  %Equal.sym(Bool, Nat.is_eq(root, 0n), False{}, rnz) : {Bool.pick(Unit -> Nat, False{} || _, u => root, u => Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), d))(Unit{}) == Bool.pick(Unit -> Nat, False{} || _, u => root, u => Tree.space_of(f1, xs, Tree.parent(xs, root)))(Unit{}) : Nat}
  MV2.tn(Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), d), Tree.space_of(f1, xs, d), Tree.space_of(f1, xs, Tree.parent(xs, root)), SO1.so_w2(f1, xs, rel, root, d, d, kr, SA.anc_low(f1, 1n+List.length(&2, T.Fact, xs), xs, root, d, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+f1, f1, fF, RI.ge_s1(f1)), nbd)), MV2.tn(Tree.space_of(f1, xs, d), S, Tree.space_of(f1, xs, Tree.parent(xs, root)), MV2.tn(Tree.space_of(f1, xs, d), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), S, SO1.so_fi(qa1, f1, 1n+List.length(&2, T.Fact, xs), xs, d, apd, N.ge_trans(f1, 1n+qa1, qa1, ada, RI.ge_s1(qa1)), gq), sd), Equal.sym(Nat, Tree.space_of(f1, xs, Tree.parent(xs, root)), S, MV2.tn(Tree.space_of(f1, xs, Tree.parent(xs, root)), Tree.space_of(List.length(&2, T.Fact, xs), xs, Tree.parent(xs, root)), S, SO1.so_fi(qb1, f1, List.length(&2, T.Fact, xs), xs, Tree.parent(xs, root), apr, N.ge_trans(f1, 1n+qb1, qb1, adb, RI.ge_s1(qb1)), N.ge_trans(List.length(&2, T.Fact, xs), f1, qb1, fF, N.ge_trans(f1, 1n+qb1, qb1, adb, RI.ge_s1(qb1)))), OP.sup(List.length(&2, T.Fact, xs), xs, root, S, rnz, k2r, sr)))))

def so_w4b(b: Bool, +m1: Nat, +f1: Nat, +qb1: Nat, +qa1: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +x: Nat, +eb: {Nat.is_eq(root, x) == b : Bool}, +an: {b || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(m1, xs, root, Tree.parent(xs, x)))(Unit{}) == True{} : Bool}, +ebx: {Tree.alive_path(1n+qb1, P.proj(TF.TC(), xs), x) == True{} : Bool}, +eax: {Tree.alive_path(1n+qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x) == True{} : Bool}, +adb: {Nat.is_ge(1n+f1, 2n+qb1) == True{} : Bool}, +ada: {Nat.is_ge(1n+f1, 2n+qa1) == True{} : Bool}, +fF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+f1) == True{} : Bool}, +mF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+m1) == True{} : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, ih: {Tree.ancestor(m1, xs, root, Tree.parent(xs, x)) == True{} : Bool} -> {Tree.alive_path(qb1, P.proj(TF.TC(), xs), Tree.parent(xs, x)) == True{} : Bool} -> {Tree.alive_path(qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), Tree.parent(xs, x)) == True{} : Bool} -> {Nat.is_ge(f1, 1n+qb1) == True{} : Bool} -> {Nat.is_ge(f1, 1n+qa1) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), f1) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), m1) == True{} : Bool} -> {Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, x)) == Tree.space_of(f1, xs, Tree.parent(xs, x)) : Nat}) -> {Tree.space_of(1n+f1, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(1n+f1, xs, x) : Nat}:
  match b:
    case True{}:
      +e = N.eq_of_is_eq(root, x, eb)
      %e : {Tree.space_of(1n+f1, F.set_field(xs, rel, root, d, 0n), _) == Tree.space_of(1n+f1, xs, _) : Nat}
      so_rt(f1, qb1, qa1, xs, rel, root, d, S, MV2.cp(1n+qb1, P.proj(TF.TC(), xs), x, root, Equal.sym(Nat, root, x, e), ebx), MV2.cp(1n+qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x, root, Equal.sym(Nat, root, x, e), eax), adb, ada, fF, kr, kr0, pd, nbd, sd, sr, rk, rp, ts)
    case False{}:
      +n0 = OP.pkt(Nat.is_eq(x, 0n), Tree.ancestor(m1, xs, root, Tree.parent(xs, x)), an)
      +n2 = OP.k2b(Nat.is_eq(Tree.node_kind(xs, x), 2n), xs, root, x, {==}, n0, rk, rp, ts, SA.anc_mono(1n+m1, 1n+List.length(&2, T.Fact, xs), xs, root, x, mF, L.or_true_r2(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(m1, xs, root, Tree.parent(xs, x)))(Unit{}), an)))
      +ne2 = MV2.nes(x, root, eb)
      %Equal.sym(Nat, Tree.node_kind(F.set_field(xs, rel, root, d, 0n), x), Tree.node_kind(xs, x), MO.kd_off(xs, rel, root, d, x, eb, ne2)) : {Bool.pick(Unit -> Nat, Nat.is_eq(_, 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(f1, xs, Tree.parent(xs, x)))(Unit{}) : Nat}
      %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, eb, ne2)) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), _))(Unit{}) == Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), u => x, u => Tree.space_of(f1, xs, Tree.parent(xs, x)))(Unit{}) : Nat}
      SO1.so_q(Nat.is_eq(Tree.node_kind(xs, x), 2n) || Nat.is_eq(x, 0n), x, Tree.space_of(f1, F.set_field(xs, rel, root, d, 0n), Tree.parent(xs, x)), Tree.space_of(f1, xs, Tree.parent(xs, x)), c => ih(OP.pkx(Nat.is_eq(x, 0n), Tree.ancestor(m1, xs, root, Tree.parent(xs, x)), an), SA.nt_step(xs, x, qb1, ebx, n0, n2), MV2.cp(qa1, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, eb, ne2), SA.nt_step(F.set_field(xs, rel, root, d, 0n), x, qa1, eax, n0, WC.k2t(F.set_field(xs, rel, root, d, 0n), xs, x, MO.kd_off(xs, rel, root, d, x, eb, ne2), n2))), adb, ada, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+f1, f1, fF, RI.ge_s1(f1)), N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+m1, m1, mF, RI.ge_s1(m1))))

# Beneath the moved node the space is unchanged.
def so_w4(m: Nat, f: Nat, qb: Nat, qa: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +S: Nat, +x: Nat, an: {Tree.ancestor(m, xs, root, x) == True{} : Bool}, ebx: {Tree.alive_path(qb, P.proj(TF.TC(), xs), x) == True{} : Bool}, eax: {Tree.alive_path(qa, P.proj(TF.TC(), F.set_field(xs, rel, root, d, 0n)), x) == True{} : Bool}, adb: {Nat.is_ge(f, 1n+qb) == True{} : Bool}, ada: {Nat.is_ge(f, 1n+qa) == True{} : Bool}, fF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), f) == True{} : Bool}, mF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), m) == True{} : Bool}, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, +kr0: {Tree.node_kind(F.set_field(xs, rel, root, d, 0n), root) == Tree.node_kind(xs, root) : Nat}, +pd: {Tree.parent(F.set_field(xs, rel, root, d, 0n), root) == d : Nat}, +nbd: {Tree.beneath(xs, root, d) == False{} : Bool}, +sd: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d) == S : Nat}, +sr: {Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root) == S : Nat}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.space_of(f, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(f, xs, x) : Nat}:
  match m f qb qa:
    case 0n _ _ _:
      L.absurd_ft({Tree.space_of(f, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(f, xs, x) : Nat}, an)
    case 1n+m1 0n _ _:
      L.absurd_ft({Tree.space_of(0n, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(0n, xs, x) : Nat}, adb)
    case 1n+m1 1n+f1 0n _:
      L.absurd_ft({Tree.space_of(1n+f1, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(1n+f1, xs, x) : Nat}, ebx)
    case 1n+m1 1n+f1 1n+qb1 0n:
      L.absurd_ft({Tree.space_of(1n+f1, F.set_field(xs, rel, root, d, 0n), x) == Tree.space_of(1n+f1, xs, x) : Nat}, eax)
    case 1n+(+m1) 1n+(+f1) 1n+(+qb1) 1n+(+qa1):
      so_w4b(Nat.is_eq(root, x), m1, f1, qb1, qa1, xs, rel, root, d, S, x, {==}, an, ebx, eax, adb, ada, fF, mF, kr, kr0, pd, nbd, sd, sr, rk, rp, ts, y1 => y2 => y3 => y4 => y5 => y6 => y7 => so_w4(m1, f1, qb1, qa1, xs, rel, root, d, S, Tree.parent(xs, x), y1, y2, y3, y4, y5, y6, y7, kr, kr0, pd, nbd, sd, sr, rk, rp, ts))

def nbz(b: Bool, +p: Nat, +xs: List<&2, T.Fact>, +root: Nat, +nz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {Bool.pick(Unit -> Bool, b, u => False{}, u => Tree.ancestor(p, xs, root, 0n))(Unit{}) == False{} : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      AL.az(p, xs, root, nz)

def nbk(f: Nat, +xs: List<&2, T.Fact>, +root: Nat, +y: Nat, +k2: {Nat.is_eq(Tree.node_kind(xs, y), 2n) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.ancestor(f, xs, root, y) == False{} : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      %Equal.sym(Bool, Nat.is_eq(root, y), False{}, MV2.nes(root, y, SC.txb(Nat.is_eq(y, root), xs, y, root, {==}, k2, WC.rk2(xs, root, rk)))) : {_ || Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, y)))(Unit{}) == False{} : Bool}
      %Equal.sym(Nat, Tree.parent(xs, y), 0n, SM.par0(xs, y, k2, ts)) : {False{} || Bool.pick(Unit -> Bool, Nat.is_eq(y, 0n), u => False{}, u => Tree.ancestor(p, xs, root, _))(Unit{}) == False{} : Bool}
      nbz(Nat.is_eq(y, 0n), p, xs, root, AL.gz_ne(root, rp))

def nbb(b: Bool, +f: Nat, +xs: List<&2, T.Fact>, +root: Nat, +y: Nat, eb: {Nat.is_eq(y, 0n) == b : Bool}, e: {b || Nat.is_eq(Tree.node_kind(xs, y), 2n) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.ancestor(f, xs, root, y) == False{} : Bool}:
  match b:
    case True{}:
      %Equal.sym(Nat, y, 0n, N.eq_of_is_eq(y, 0n, eb)) : {Tree.ancestor(f, xs, root, _) == False{} : Bool}
      AL.az(f, xs, root, AL.gz_ne(root, rp))
    case False{}:
      nbk(f, xs, root, y, e, rk, rp, ts)

# The moved node is never above the root or a space.
def nb_sp(+f: Nat, +xs: List<&2, T.Fact>, +root: Nat, +y: Nat, e: {Nat.is_eq(y, 0n) || Nat.is_eq(Tree.node_kind(xs, y), 2n) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.ancestor(f, xs, root, y) == False{} : Bool}:
  nbb(Nat.is_eq(y, 0n), f, xs, root, y, {==}, e, rk, rp, ts)
