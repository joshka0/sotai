import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/exposure.bend as Ex
import ../laws/move-progress.bend as MP
import ../laws/support.bend as S0
import ./logic.bend as L
import ./nat.bend as N
import ./ts-lib.bend as TS
import ./pz-lib.bend as Z
import ./ts-cmd.bend as TC
import ./mw-gain3.bend as MG3
import ./ep-lib.bend as EL
import ./ep-lib2.bend as EL2
import ./ep-k.bend as TO
import ./ep-mv1.bend as MV1
import ./ep-mv2.bend as MV2
import ./ep-mv4.bend as EM4
import ./sa-ch.bend as SC
import ./sv-anc.bend as SA
import ./sv-len.bend as SL
import ./sv-as7.bend as AS7

def gt0(r: Nat, e: {Nat.is_eq(r, 0n) == False{} : Bool}) -> {Nat.is_gt(r, 0n) == True{} : Bool}:
  match r:
    case 0n:
      L.absurd({Nat.is_gt(0n, 0n) == True{} : Bool}, e)
    case 1n+p:
      {==}

def f3(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}) -> {b3 == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft({b3 == True{} : Bool}, e)
    case False{} True{} _ _:
      L.absurd_ft({b3 == True{} : Bool}, e)
    case False{} False{} True{} _:
      {==}
    case False{} False{} False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} False{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def f4(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}, eb: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == False{} : Bool}) -> {b4 == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft({b4 == True{} : Bool}, e)
    case False{} True{} _ _:
      L.absurd_ft({b4 == True{} : Bool}, e)
    case False{} False{} True{} _:
      L.absurd({b4 == True{} : Bool}, eb)
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)

def k4v(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}, eb: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == False{} : Bool}) -> {Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))) == 4n : Nat}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft({1n == 4n : Nat}, e)
    case False{} True{} _ _:
      L.absurd_ft({2n == 4n : Nat}, e)
    case False{} False{} True{} _:
      L.absurd({3n == 4n : Nat}, eb)
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.absurd_ft({0n == 4n : Nat}, e)

# A safe move never widens readers.
def nwb(b: Bool, +xs: List<&2, T.Fact>, +root: Nat, +d: Nat, +at: Nat, +eb: {Nat.is_eq(Tree.node_kind(xs, root), 3n) == b : Bool}, +alr: {Tree.alive(xs, root) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +pv: {Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, root), 4n)) == True{} : Bool}, +nb: {Tree.beneath(xs, root, d) == False{} : Bool}, +se: {Nat.is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d)) == True{} : Bool}, +nt: {MP.neutral_chains(xs, xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), root, d) == True{} : Bool}, +iv: {Z.allz(xs) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}, +ep1: {EL.EP(xs) == True{} : Bool}, +uc: {S0.unique_ids(V.candidates(xs)) == True{} : Bool}) -> {Bool.not(Ex.widens(xs, root, d, at)) == True{} : Bool}:
  match b:
    case True{}:
      +rnz = MG3.rnz(xs, root, rk)
      +ns = TC.k3s(Nat.is_eq(root, 0n), F.exists(F.field(xs, T.Space{}, root)), F.exists(F.field(xs, T.Folder{}, root)), F.exists(F.field(xs, T.Page{}, root)), rk)
      +kr0 = MV2.tn(Tree.node_kind(F.set_field(xs, T.Folder{}, root, d, 0n), root), 3n, Tree.node_kind(xs, root), MV1.ky_fo(xs, root, d, rnz, ns), Equal.sym(Nat, Tree.node_kind(xs, root), 3n, N.eq_of_is_eq(Tree.node_kind(xs, root), 3n, eb)))
      +pd = MV1.py_fo(xs, root, d)
      +fex = f3(Nat.is_eq(root, 0n), F.exists(F.field(xs, T.Space{}, root)), F.exists(F.field(xs, T.Folder{}, root)), F.exists(F.field(xs, T.Page{}, root)), eb)
      +kS = SC.ch2(1n+List.length(&2, T.Fact, xs), xs, root, iv, EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, root, alr), rnz)
      +ald = L.and_l(Tree.alive(xs, d), Nat.is_eq(Tree.node_kind(xs, d), 2n) || Nat.is_eq(Tree.node_kind(xs, d), 3n) || (Nat.is_eq(Tree.node_kind(xs, root), 4n) && Nat.is_eq(Tree.node_kind(xs, d), 4n)), pv)
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, root), 3n), True{}, eb) : {Bool.not(Ex.gains_subject(xs, F.set_field(xs, Bool.pick(T.Relation, _, T.Folder{}, T.Page{}), root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, Bool.pick(T.Relation, _, T.Folder{}, T.Page{}), root, d, 0n), at, root)) == True{} : Bool}
      L.not_false(Ex.gains_subject(xs, F.set_field(xs, T.Folder{}, root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, T.Folder{}, root, d, 0n), at, root), AS7.nw(xs, T.Folder{}, root, d, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), at, {==}, kr0, pd, nb, Equal.sym(Nat, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), N.eq_of_is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), se)), {==}, rk, gt0(root, rnz), kS, ts, nt, ald, alr, ep1, EM4.emb(True{}, xs, root, d, eb, rk, alr, ald, nb, ep1), SL.ln_eq(xs, T.Folder{}, root, d, {==}, uc, fex), SA.sp_ex(xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), SC.s0(xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), kS), kS)))
    case False{}:
      +rnz = MG3.rnz(xs, root, rk)
      +ns = TC.k3s(Nat.is_eq(root, 0n), F.exists(F.field(xs, T.Space{}, root)), F.exists(F.field(xs, T.Folder{}, root)), F.exists(F.field(xs, T.Page{}, root)), rk)
      +nf = TO.k4f(Nat.is_eq(root, 0n), F.exists(F.field(xs, T.Space{}, root)), F.exists(F.field(xs, T.Folder{}, root)), F.exists(F.field(xs, T.Page{}, root)), rk, eb)
      +kr0 = MV2.tn(Tree.node_kind(F.set_field(xs, T.Page{}, root, d, 0n), root), 4n, Tree.node_kind(xs, root), MV1.ky_pg(xs, root, d, rnz, ns, nf), Equal.sym(Nat, Tree.node_kind(xs, root), 4n, k4v(Nat.is_eq(root, 0n), F.exists(F.field(xs, T.Space{}, root)), F.exists(F.field(xs, T.Folder{}, root)), F.exists(F.field(xs, T.Page{}, root)), rk, eb)))
      +pd = MV1.py_pg(xs, root, d, nf)
      +fex = f4(Nat.is_eq(root, 0n), F.exists(F.field(xs, T.Space{}, root)), F.exists(F.field(xs, T.Folder{}, root)), F.exists(F.field(xs, T.Page{}, root)), rk, eb)
      +kS = SC.ch2(1n+List.length(&2, T.Fact, xs), xs, root, iv, EL2.ap_N(1n+List.length(&2, T.Fact, xs), xs, root, alr), rnz)
      +ald = L.and_l(Tree.alive(xs, d), Nat.is_eq(Tree.node_kind(xs, d), 2n) || Nat.is_eq(Tree.node_kind(xs, d), 3n) || (Nat.is_eq(Tree.node_kind(xs, root), 4n) && Nat.is_eq(Tree.node_kind(xs, d), 4n)), pv)
      %Equal.sym(Bool, Nat.is_eq(Tree.node_kind(xs, root), 3n), False{}, eb) : {Bool.not(Ex.gains_subject(xs, F.set_field(xs, Bool.pick(T.Relation, _, T.Folder{}, T.Page{}), root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, Bool.pick(T.Relation, _, T.Folder{}, T.Page{}), root, d, 0n), at, root)) == True{} : Bool}
      L.not_false(Ex.gains_subject(xs, F.set_field(xs, T.Page{}, root, d, 0n), T.Anonymous{}, at, root) || Ex.gains_subjects(xs, xs, F.set_field(xs, T.Page{}, root, d, 0n), at, root), AS7.nw(xs, T.Page{}, root, d, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), at, {==}, kr0, pd, nb, Equal.sym(Nat, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), N.eq_of_is_eq(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, d), se)), {==}, rk, gt0(root, rnz), kS, ts, nt, ald, alr, ep1, EM4.emb(False{}, xs, root, d, eb, rk, alr, ald, nb, ep1), SL.ln_eq(xs, T.Page{}, root, d, {==}, uc, fex), SA.sp_ex(xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), SC.s0(xs, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, root), kS), kS)))
