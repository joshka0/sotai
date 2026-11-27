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

def inh_q(b: Bool, -c0: Nat, -A: Nat, -B: Nat, f: {b == False{} : Bool} -> {A == B : Nat}) -> {Nat.max(c0, Bool.pick(Unit -> Nat, b, z => 0n, z => A)(Unit{})) == Nat.max(c0, Bool.pick(Unit -> Nat, b, z => 0n, z => B)(Unit{})) : Nat}:
  match b:
    case True{}:
      {==}
    case False{}:
      %Equal.sym(Nat, A, B, f({==})) : {Nat.max(c0, _) == Nat.max(c0, B) : Nat}
      {==}

# Off the moved subtree the walk is unchanged.
def inh_w2(f: Nat, +xs: List<&2, T.Fact>, +rel: T.Relation, +root: Nat, +d: Nat, +u: Nat, +x: Nat, +kr: {Nat.is_eq(F.relation_code(rel), 11n) || Nat.is_eq(F.relation_code(rel), 12n) == True{} : Bool}, na: {Tree.ancestor(f, xs, root, x) == False{} : Bool}) -> {Roles.inherited(f, F.set_field(xs, rel, root, d, 0n), u, x) == Roles.inherited(f, xs, u, x) : Nat}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      +na2 = na
      +ne = L.or_false_l(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      +rest = L.or_false_r(Nat.is_eq(root, x), Bool.pick(Unit -> Bool, Nat.is_eq(x, 0n), u => False{}, u => Tree.ancestor(p, xs, root, Tree.parent(xs, x)))(Unit{}), na2)
      %Equal.sym(Nat, Roles.direct(F.set_field(xs, rel, root, d, 0n), F.set_field(xs, rel, root, d, 0n), u, x), Roles.direct(xs, xs, u, x), FM.dr_eq(xs, rel, root, d, u, x, kr)) : {Nat.max(_, Bool.pick(Unit -> Nat, Nat.is_eq(x, 0n) || F.flag(F.set_field(xs, rel, root, d, 0n), T.Restricted{}, x), z => 0n, z => Roles.inherited(p, F.set_field(xs, rel, root, d, 0n), u, Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{})) == Nat.max(Roles.direct(xs, xs, u, x), Bool.pick(Unit -> Nat, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => 0n, z => Roles.inherited(p, xs, u, Tree.parent(xs, x)))(Unit{})) : Nat}
      %Equal.sym(Bool, F.flag(F.set_field(xs, rel, root, d, 0n), T.Restricted{}, x), F.flag(xs, T.Restricted{}, x), FR.hs_off(xs, rel, root, d, T.Restricted{}, x, 0n, 0n, FR.nc(rel, 16n, kr, {==}, {==}), FR.ncr(rel, 16n, kr, {==}, {==}))) : {Nat.max(Roles.direct(xs, xs, u, x), Bool.pick(Unit -> Nat, Nat.is_eq(x, 0n) || _, z => 0n, z => Roles.inherited(p, F.set_field(xs, rel, root, d, 0n), u, Tree.parent(F.set_field(xs, rel, root, d, 0n), x)))(Unit{})) == Nat.max(Roles.direct(xs, xs, u, x), Bool.pick(Unit -> Nat, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => 0n, z => Roles.inherited(p, xs, u, Tree.parent(xs, x)))(Unit{})) : Nat}
      %Equal.sym(Nat, Tree.parent(F.set_field(xs, rel, root, d, 0n), x), Tree.parent(xs, x), MO.pa_off(xs, rel, root, d, x, ne, MV2.nes(x, root, ne))) : {Nat.max(Roles.direct(xs, xs, u, x), Bool.pick(Unit -> Nat, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => 0n, z => Roles.inherited(p, F.set_field(xs, rel, root, d, 0n), u, _))(Unit{})) == Nat.max(Roles.direct(xs, xs, u, x), Bool.pick(Unit -> Nat, Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), z => 0n, z => Roles.inherited(p, xs, u, Tree.parent(xs, x)))(Unit{})) : Nat}
      inh_q(Nat.is_eq(x, 0n) || F.flag(xs, T.Restricted{}, x), Roles.direct(xs, xs, u, x), Roles.inherited(p, F.set_field(xs, rel, root, d, 0n), u, Tree.parent(xs, x)), Roles.inherited(p, xs, u, Tree.parent(xs, x)), c => inh_w2(p, xs, rel, root, d, u, Tree.parent(xs, x), kr, MV2.pkf(Nat.is_eq(x, 0n), Tree.ancestor(p, xs, root, Tree.parent(xs, x)), L.or_false_l(Nat.is_eq(x, 0n), F.flag(xs, T.Restricted{}, x), c), rest)))

def inh_ws1(f1: Nat, +xs: List<&2, T.Fact>, +u: Nat, +S: Nat, p0: {Tree.parent(xs, S) == 0n : Nat}, ge: {Nat.is_ge(f1, 1n) == True{} : Bool}) -> {Roles.inherited(1n+f1, xs, u, S) == Roles.inherited(2n, xs, u, S) : Nat}:
  match f1:
    case 0n:
      L.absurd_ft({Roles.inherited(1n, xs, u, S) == Roles.inherited(2n, xs, u, S) : Nat}, ge)
    case 1n+(+f2):
      %Equal.sym(Nat, Tree.parent(xs, S), 0n, p0) : {Nat.max(Roles.direct(xs, xs, u, S), Bool.pick(Unit -> Nat, Nat.is_eq(S, 0n) || F.flag(xs, T.Restricted{}, S), z => 0n, z => Roles.inherited(1n+f2, xs, u, _))(Unit{})) == Nat.max(Roles.direct(xs, xs, u, S), Bool.pick(Unit -> Nat, Nat.is_eq(S, 0n) || F.flag(xs, T.Restricted{}, S), z => 0n, z => Roles.inherited(1n, xs, u, _))(Unit{})) : Nat}
      {==}

# At a space every adequate fuel gives the same walk.
def inh_ws(f: Nat, +xs: List<&2, T.Fact>, +u: Nat, +S: Nat, p0: {Tree.parent(xs, S) == 0n : Nat}, ge: {Nat.is_ge(f, 2n) == True{} : Bool}) -> {Roles.inherited(f, xs, u, S) == Roles.inherited(2n, xs, u, S) : Nat}:
  match f:
    case 0n:
      L.absurd_ft({Roles.inherited(0n, xs, u, S) == Roles.inherited(2n, xs, u, S) : Nat}, ge)
    case 1n+(+f1):
      inh_ws1(f1, xs, u, S, p0, ge)

def inh_w3b(b0: Bool, b2: Bool, +q1: Nat, +f1: Nat, +j1: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +u: Nat, +a: Nat, +which: Bool, +k: Nat, +eb0: {Nat.is_eq(a, 0n) == b0 : Bool}, +eb2: {Nat.is_eq(Tree.node_kind(xs, a), 2n) == b2 : Bool}, +e: {Tree.alive_path(1n+q1, P.proj(TF.TC(), xs), a) == True{} : Bool}, +ad: {Nat.is_ge(1n+f1, 2n+q1) == True{} : Bool}, +ka: {Tree.ancestor(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool}, +kF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(k, 1n+q1)) == True{} : Bool}, +sj: {Tree.space_of(1n+j1, xs, a) == S : Nat}, +jq: {Nat.is_ge(1n+j1, 1n+q1) == True{} : Bool}, +jF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), 1n+j1) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}, ih: {Tree.alive_path(q1, P.proj(TF.TC(), xs), Tree.parent(xs, a)) == True{} : Bool} -> {Nat.is_ge(f1, 1n+q1) == True{} : Bool} -> {Tree.ancestor(1n+k, xs, Tree.parent(xs, a), Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(1n+k, q1)) == True{} : Bool} -> {Tree.space_of(j1, xs, Tree.parent(xs, a)) == S : Nat} -> {Nat.is_ge(j1, q1) == True{} : Bool} -> {Nat.is_ge(1n+List.length(&2, T.Fact, xs), j1) == True{} : Bool} -> {Roles.inherited(f1, xs, u, Tree.parent(xs, a)) == Roles.inherited(2n, xs, u, S) : Nat}) -> {Roles.inherited(1n+f1, xs, u, a) == Roles.inherited(2n, xs, u, S) : Nat}:
  match b0 b2:
    case True{} _:
      L.clash({Roles.inherited(1n+f1, xs, u, a) == Roles.inherited(2n, xs, u, S) : Nat}, Nat.is_eq(S, 0n), AC.eq0(S, OP.sz(a, 1n+j1, xs, S, N.eq_of_is_eq(a, 0n, eb0), sj, N.ge_zero(j1))), SC.s0(xs, S, kS))
    case False{} True{}:
      %Equal.sym(Nat, a, S, OP.sk2(1n+j1, xs, a, S, eb2, sj, N.ge_zero(j1))) : {Roles.inherited(1n+f1, xs, u, _) == Roles.inherited(2n, xs, u, S) : Nat}
      inh_ws(1n+f1, xs, u, S, SM.par0(xs, S, kS, ts), N.ge_trans(f1, 1n+q1, 1n, ad, N.ge_zero(q1)))
    case False{} False{}:
      +oa = OP.opc_of(xs, S, root, d, a, which, kS, ts, eb2, 1n+j1, sj, AP2.ap_mono(1n+q1, 1n+j1, P.proj(TF.TC(), xs), a, jq, e), jF, k, ka, RI.ge_add_l(k, 1n+q1, 1n+List.length(&2, T.Fact, xs), kF))
      %Equal.sym(Nat, Roles.direct(xs, xs, u, a), 0n, NX2.nx_d(xs, xs, S, root, d, xs, u, a, nt, oa)) : {Nat.max(_, Bool.pick(Unit -> Nat, Nat.is_eq(a, 0n) || F.flag(xs, T.Restricted{}, a), z => 0n, z => Roles.inherited(f1, xs, u, Tree.parent(xs, a)))(Unit{})) == Roles.inherited(2n, xs, u, S) : Nat}
      %Equal.sym(Bool, Nat.is_eq(a, 0n), False{}, eb0) : {Nat.max(0n, Bool.pick(Unit -> Nat, _ || F.flag(xs, T.Restricted{}, a), z => 0n, z => Roles.inherited(f1, xs, u, Tree.parent(xs, a)))(Unit{})) == Roles.inherited(2n, xs, u, S) : Nat}
      %Equal.sym(Bool, F.flag(xs, T.Restricted{}, a), False{}, NX.nx_r(xs, xs, S, root, d, a, nt, oa)) : {Nat.max(0n, Bool.pick(Unit -> Nat, False{} || _, z => 0n, z => Roles.inherited(f1, xs, u, Tree.parent(xs, a)))(Unit{})) == Roles.inherited(2n, xs, u, S) : Nat}
      ih(SA.nt_step(xs, a, q1, e, eb0, eb2), ad, SA.anc_step(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d), ka, eb0), OP.kfs(1n+List.length(&2, T.Fact, xs), k, q1, kF), OP.sup(j1, xs, a, S, eb0, eb2, sj), jq, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+j1, j1, jF, RI.ge_s1(j1)))

# Through neutral chain nodes the walk reaches the space unchanged.
def inh_w3(q: Nat, f: Nat, j: Nat, +xs: List<&2, T.Fact>, +S: Nat, +root: Nat, +d: Nat, +u: Nat, +a: Nat, +which: Bool, +k: Nat, e: {Tree.alive_path(q, P.proj(TF.TC(), xs), a) == True{} : Bool}, ad: {Nat.is_ge(f, 1n+q) == True{} : Bool}, ka: {Tree.ancestor(k, xs, a, Bool.pick(Nat, which, Tree.parent(xs, root), d)) == True{} : Bool}, kF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(k, q)) == True{} : Bool}, sj: {Tree.space_of(j, xs, a) == S : Nat}, jq: {Nat.is_ge(j, q) == True{} : Bool}, jF: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), j) == True{} : Bool}, +kS: {Nat.is_eq(Tree.node_kind(xs, S), 2n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, S, root, d) == True{} : Bool}) -> {Roles.inherited(f, xs, u, a) == Roles.inherited(2n, xs, u, S) : Nat}:
  match q f j:
    case 0n _ _:
      L.absurd_ft({Roles.inherited(f, xs, u, a) == Roles.inherited(2n, xs, u, S) : Nat}, e)
    case 1n+q1 0n _:
      L.absurd_ft({Roles.inherited(0n, xs, u, a) == Roles.inherited(2n, xs, u, S) : Nat}, ad)
    case 1n+q1 1n+f1 0n:
      L.absurd_ft({Roles.inherited(1n+f1, xs, u, a) == Roles.inherited(2n, xs, u, S) : Nat}, jq)
    case 1n+(+q1) 1n+(+f1) 1n+(+j1):
      inh_w3b(Nat.is_eq(a, 0n), Nat.is_eq(Tree.node_kind(xs, a), 2n), q1, f1, j1, xs, S, root, d, u, a, which, k, {==}, {==}, e, ad, ka, kF, sj, jq, jF, kS, ts, nt, y1 => y2 => y3 => y4 => y5 => y6 => y7 => inh_w3(q1, f1, j1, xs, S, root, d, u, Tree.parent(xs, a), which, 1n+k, y1, y2, y3, y4, y5, y6, y7, kS, ts, nt))
