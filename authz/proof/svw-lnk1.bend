import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anon
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ts-frame.bend as TF
import ./ts-lib.bend as TS
import ./rc-inh.bend as RI
import ./ap-lib2.bend as AP2
import ./admin-content.bend as AC
import ./sm-lib.bend as SM
import ./mw-off.bend as MO
import ./ep-mv2.bend as MV2
import ./sa-ch.bend as SC
import ./sv-fr.bend as FR
import ./sv-mem.bend as FM
import ./sv-anc.bend as SA
import ./sv-nx.bend as NX
import ./sv-nx2.bend as NX2
import ./sv-op.bend as OP
import ./sv-wc.bend as WC

def lnk_q(b: Bool, -c0: Bool, -A: Bool, -B: Bool, f: {b == False{} : Bool} -> {A == B : Bool}) -> {c0 || Bool.pick(Unit -> Bool, b, z => False{}, z => A)(Unit{}) == c0 || Bool.pick(Unit -> Bool, b, z => False{}, z => B)(Unit{}) : Bool}:
  match b:
    case True{}:
      {==}
    case False{}:
      %Equal.sym(Bool, A, B, f({==})) : {c0 || _ == c0 || B : Bool}
      {==}

# Off the moved subtree the walk is unchanged.
def lnk_w2(f: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +t: Nat, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, na: {Tree.ancestor(f, xs, root, x) == False{} : Bool}) -> {Anon.link_path(f, F.set_field(xs, rel, root, d, 0n), t, x) == Anon.link_path(f, xs, t, x) : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      +na2 = na
      +ne = L.or_false_l(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      +rest = L.or_false_r(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.Restricted{}, x), F.flag(xs, T.Restricted{}, x), FR.hs_off(xs, rel, root, d, T.Restricted{}, x, 0n, 0n, FR.nc(rel, 16n, kr, {==}, {==}), FR.ncr(rel, 16n, kr, {==}, {==}))) : {Nat.is_eq(t, x) || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || _, z => False{}, z => Anon.link_path(p, F.set_field(xs, rel, root, d, 0n), t, Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{}) == Nat.is_eq(t, x) || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => False{}, z => Anon.link_path(p, xs, t, Tree.parent(xs, x)))(Unit{}) : Bool}
      %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, ne, MV2.nes(x, root, ne))) : {Nat.is_eq(t, x) || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => False{}, z => Anon.link_path(p, F.set_field(xs, rel, root, d, 0n), t, _))(Unit{}) == Nat.is_eq(t, x) || Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => False{}, z => Anon.link_path(p, xs, t, Tree.parent(xs, x)))(Unit{}) : Bool}
      lnk_q(Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), Nat.is_eq(t, x), Anon.link_path(p, F.set_field(xs, rel, root, d, 0n), t, Tree.parent(xs, x)), Anon.link_path(p, xs, t, Tree.parent(xs, x)), c => lnk_w2(p, xs, rel, root, d, t, Tree.parent(xs, x), kr, MV2.pkf(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, root, Tree.parent(xs, x)), L.or_false_l(Nat.is_eq(x, 0n), F.flag(xs, T.Restricted{}, x), c), rest)))

def lnk_ws1(f1: Nat, +xs: List<&2, T.Fact>, +t: Nat, +S: Nat, p0: {Tree.parent(xs, S) == 0n : Nat}, ge: {Nat.is_ge(f1, 1n) == True{} : Bool}) -> {Anon.link_path(1n+f1, xs, t, S) == Anon.link_path(2n, xs, t, S) : Bool}:
  match f1:
    case 0n:
      L.absurd_ft({Anon.link_path(1n, xs, t, S) == Anon.link_path(2n, xs, t, S) : Bool}, ge)
    case 1n+(+f2):
      %Equal.sym(Nat, Tree.parent(xs, S), 0n, p0) : {Nat.is_eq(t, S) || Bool.pick(Unit -> Bool, Nat.is_eq(S, 0n) || F.flag(xs, T.Restricted{}, S), z => False{}, z => Anon.link_path(1n+f2, xs, t, _))(Unit{}) == Nat.is_eq(t, S) || Bool.pick(Unit -> Bool, Nat.is_eq(S, 0n) || F.flag(xs, T.Restricted{}, S), z => False{}, z => Anon.link_path(1n, xs, t, _))(Unit{}) : Bool}
      {==}

# At a space every adequate fuel gives the same walk.
def lnk_ws(f: Nat, +xs: List<&2, T.Fact>, +t: Nat, +S: Nat, p0: {Tree.parent(xs, S) == 0n : Nat}, ge: {Nat.is_ge(f, 2n) == True{} : Bool}) -> {Anon.link_path(f, xs, t, S) == Anon.link_path(2n, xs, t, S) : Bool}:
  match f:
    case 0n:
      L.absurd_ft({Anon.link_path(0n, xs, t, S) == Anon.link_path(2n, xs, t, S) : Bool}, ge)
    case 1n+(+f1):
      lnk_ws1(f1, xs, t, S, p0, ge)

def lnk_w3b(b0: Bool, b2: Bool, +q1: Nat, +f1: Nat, +j1: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +t: Nat, +a: Nat, +which: Bool, +k: Nat, +eb0: {Nat.is_eq(a, 0n) == b0 : Bool}, +eb2: {Nat.is_eq(Tree.node_kind(xs, a), 2n) == b2 : Bool}, +e: {Tree.alive_path(1n+q1, P.proj(TF.TC(), xs), a) == True{} : Bool}, +ad: {Nat.is_ge(1n+f1, 2n+q1) == True{} : Bool}, +ka: {Tree.ancestor(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool}, +kF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(k, 1n+q1)) == True{} : Bool}, +sj: {Tree.space_of(1n+j1, xs, a) == S : Nat}, +jq: {Nat.is_ge(1n+j1, 1n+q1) == True{} : Bool}, +jF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+j1) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ot: {MP.on_parent_chains(xs, S, root, d, t) == False{} : Bool}, ih: {Tree.alive_path(q1, P.proj(TF.TC(), xs), Tree.parent(xs, a)) == True{} : Bool} -> {Nat.is_ge(f1, 1n+q1) == True{} : Bool} -> {Tree.ancestor(1n+k, xs, Tree.parent(xs, a), Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(1n+k, q1)) == True{} : Bool} -> {Tree.space_of(j1, xs, Tree.parent(xs, a)) == S : Nat} -> {Nat.is_ge(j1, q1) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), j1) == True{} : Bool} -> {Anon.link_path(f1, xs, t, Tree.parent(xs, a)) == Anon.link_path(2n, xs, t, S) : Bool}) -> {Anon.link_path(1n+f1, xs, t, a) == Anon.link_path(2n, xs, t, S) : Bool}:
  match b0 b2:
    case True{} _:
      L.clash({Anon.link_path(1n+f1, xs, t, a) == Anon.link_path(2n, xs, t, S) : Bool}, Nat.is_eq(S, 0n), AC.eq0(S, OP.sz(a, 1n+j1, xs, S, N.eq_of_is_eq(a, 0n, eb0), sj, N.ge_zero(j1))), SC.s0(xs, S, kS))
    case False{} True{}:
      %Equal.sym(Nat, a, S, OP.sk2(1n+j1, xs, a, S, eb2, sj, N.ge_zero(j1))) : {Anon.link_path(1n+f1, xs, t, _) == Anon.link_path(2n, xs, t, S) : Bool}
      lnk_ws(1n+f1, xs, t, S, SM.par0(xs, S, kS, ts), N.ge_trans(f1, 1n+q1, 1n, ad, N.ge_zero(q1)))
    case False{} False{}:
      +oa = OP.opc_of(xs, S, root, d, a, which, kS, ts, eb2, 1n+j1, sj, AP2.ap_mono(1n+q1, 1n+j1, P.proj(TF.TC(), xs), a, jq, e), jF, k, ka, RI.ge_add_l(k, 1n+q1, 1n+List.length(&2, T.Fact, xs), kF))
      %Equal.sym(Bool, Nat.is_eq(t, a), False{}, WC.lnk_neut(xs, S, root, d, t, a, ot, oa)) : {_ || Bool.pick(Unit -> Bool, Nat.is_eq(a, 0n) || F.flag(xs, T.Restricted{}, a), z => False{}, z => Anon.link_path(f1, xs, t, Tree.parent(xs, a)))(Unit{}) == Anon.link_path(2n, xs, t, S) : Bool}
      %Equal.sym(Bool, Nat.is_eq(a, 0n), False{}, eb0) : {False{} || Bool.pick(Unit -> Bool, _ || F.flag(xs, T.Restricted{}, a), z => False{}, z => Anon.link_path(f1, xs, t, Tree.parent(xs, a)))(Unit{}) == Anon.link_path(2n, xs, t, S) : Bool}
      %Equal.sym(Bool, F.flag(xs, T.Restricted{}, a), False{}, NX.nx_r(xs, xs, S, root, d, a, nt, oa)) : {False{} || Bool.pick(Unit -> Bool, False{} || _, z => False{}, z => Anon.link_path(f1, xs, t, Tree.parent(xs, a)))(Unit{}) == Anon.link_path(2n, xs, t, S) : Bool}
      ih(SA.nt_step(xs, a, q1, e, eb0, eb2), ad, SA.anc_step(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d), ka, eb0), OP.kfs(1n+List.length(&2, T.Fact, xs), k, q1, kF), OP.sup(j1, xs, a, S, eb0, eb2, sj), jq, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+j1, j1, jF, RI.ge_s1(j1)))

# Through neutral chain nodes the walk reaches the space unchanged.
def lnk_w3(q: Nat, f: Nat, j: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +t: Nat, +a: Nat, +which: Bool, +k: Nat, e: {Tree.alive_path(q, P.proj(TF.TC(), xs), a) == True{} : Bool}, ad: {Nat.is_ge(f, 1n+q) == True{} : Bool}, ka: {Tree.ancestor(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool}, kF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(k, q)) == True{} : Bool}, sj: {Tree.space_of(j, xs, a) == S : Nat}, jq: {Nat.is_ge(j, q) == True{} : Bool}, jF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), j) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, +ot: {MP.on_parent_chains(xs, S, root, d, t) == False{} : Bool}) -> {Anon.link_path(f, xs, t, a) == Anon.link_path(2n, xs, t, S) : Bool}:
  match q f j:
    case 0n _ _:
      L.absurd_ft({Anon.link_path(f, xs, t, a) == Anon.link_path(2n, xs, t, S) : Bool}, e)
    case 1n+q1 0n _:
      L.absurd_ft({Anon.link_path(0n, xs, t, a) == Anon.link_path(2n, xs, t, S) : Bool}, ad)
    case 1n+q1 1n+f1 0n:
      L.absurd_ft({Anon.link_path(1n+f1, xs, t, a) == Anon.link_path(2n, xs, t, S) : Bool}, jq)
    case 1n+(+q1) 1n+(+f1) 1n+(+j1):
      lnk_w3b(Nat.is_eq(a, 0n), Nat.is_eq(Tree.node_kind(xs, a), 2n), q1, f1, j1, xs, S, root, d, t, a, which, k, {==}, {==}, e, ad, ka, kF, sj, jq, jF, kS, ts, nt, ot, y1 => y2 => y3 => y4 => y5 => y6 => y7 => lnk_w3(q1, f1, j1, xs, S, root, d, t, Tree.parent(xs, a), which, 1n+k, y1, y2, y3, y4, y5, y6, y7, kS, ts, nt, ot))
