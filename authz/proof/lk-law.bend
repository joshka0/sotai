import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./cu-lib2.bend as CL2
import ./lk-gen.bend as LG
import ./lk-scan.bend as LS

def kz(kind: T.ResourceType, -G: Type, e: {Nat.is_eq(0n, V.type_code(kind)) == True{} : Bool}) -> G:
  match kind:
    case T.InstanceType{}:
      L.absurd_ft(G, e)
    case T.SpaceType{}:
      L.absurd_ft(G, e)
    case T.FolderType{}:
      L.absurd_ft(G, e)
    case T.PageType{}:
      L.absurd_ft(G, e)

def z_sym(+r: Nat, e: {Nat.is_eq(r, 0n) == True{} : Bool}) -> {Nat.is_eq(0n, r) == True{} : Bool}:
  %N.is_eq_sym(r, 0n) : {_ == True{} : Bool}
  e

def kdi(b1: Bool, b2: Bool, b3: Bool, b4: Bool, +xs: List<&2, T.Fact>, +r: Nat, +kind: T.ResourceType, eb1: {Nat.is_eq(r, 0n) == b1 : Bool}, eb2: {F.exists(F.field(xs, T.Space{}, r)) == b2 : Bool}, eb3: {F.exists(F.field(xs, T.Folder{}, r)) == b3 : Bool}, eb4: {F.exists(F.field(xs, T.Page{}, r)) == b4 : Bool}, kd: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), V.type_code(kind)) == True{} : Bool}) -> {Nat.is_eq(0n, r) || V.listed(V.candidates(xs), r) == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.or_true_l(Nat.is_eq(0n, r), V.listed(V.candidates(xs), r), z_sym(r, eb1))
    case False{} True{} _ _:
      L.or_true_r2(Nat.is_eq(0n, r), V.listed(V.candidates(xs), r), CL2.ex_listed(xs, T.Space{}, r, eb2, {==}))
    case False{} False{} True{} _:
      L.or_true_r2(Nat.is_eq(0n, r), V.listed(V.candidates(xs), r), CL2.ex_listed(xs, T.Folder{}, r, eb3, {==}))
    case False{} False{} False{} True{}:
      L.or_true_r2(Nat.is_eq(0n, r), V.listed(V.candidates(xs), r), CL2.ex_listed(xs, T.Page{}, r, eb4, {==}))
    case False{} False{} False{} False{}:
      kz(kind, {Nat.is_eq(0n, r) || V.listed(V.candidates(xs), r) == True{} : Bool}, kd)

# A node of the requested type is among the ids a lookup scans.
def kd_ids(+xs: List<&2, T.Fact>, +r: Nat, +kind: T.ResourceType, kd: {Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)) == True{} : Bool}) -> {V.listed(0n <> V.candidates(xs), r) == True{} : Bool}:
  kdi(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), xs, r, kind, {==}, {==}, {==}, {==}, kd)

def spi(b1: Bool, b2: Bool, b3: Bool, b4: Bool, +xs: List<&2, T.Fact>, +r: Nat, eb2: {F.exists(F.field(xs, T.Space{}, r)) == b2 : Bool}, e: {Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == True{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} _ _ _:
      L.absurd_ft({V.listed(V.candidates(xs), r) == True{} : Bool}, e)
    case False{} True{} _ _:
      CL2.ex_listed(xs, T.Space{}, r, eb2, {==})
    case False{} False{} True{} _:
      L.absurd_ft({V.listed(V.candidates(xs), r) == True{} : Bool}, e)
    case False{} False{} False{} True{}:
      L.absurd_ft({V.listed(V.candidates(xs), r) == True{} : Bool}, e)
    case False{} False{} False{} False{}:
      L.absurd_ft({V.listed(V.candidates(xs), r) == True{} : Bool}, e)

def sp_in(+xs: List<&2, T.Fact>, +r: Nat, e: {Nat.is_eq(Tree.node_kind(xs, r), 2n) == True{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  spi(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), xs, r, {==}, e)

def si_eq(+xs: List<&2, T.Fact>, q: T.Request) -> {S.signed_in(xs, q) == V.signed_in(xs, q) : Bool}:
  match q:
    case T.Request{sub, now, link}:
      match sub:
        case T.User{u}:
          {==}
        case T.Group{g}:
          {==}
        case T.Agent{a}:
          {==}
        case T.Anonymous{}:
          {==}

def s2v(+xs: List<&2, T.Fact>, +q: T.Request, -b: Bool, e: {S.signed_in(xs, q) == b : Bool}) -> {V.signed_in(xs, q) == b : Bool}:
  %si_eq(xs, q) : {_ == b : Bool}
  e

def ro(a: Bool, b: Bool, -c: Bool, e: {a && b && c == True{} : Bool}) -> {b && a && c == True{} : Bool}:
  match a b:
    case True{} True{}:
      e
    case True{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} _:
      L.absurd_ft({b && False{} && c == True{} : Bool}, e)

def tr(-X: Bool, -Y: Bool, eq: {X == Y : Bool}, h: {X == True{} : Bool}) -> {Y == True{} : Bool}:
  %eq : {_ == True{} : Bool}
  h

def bs4(-X: Bool, l1: Bool, w: Bool, k: Bool, +c: Bool, eq: {X == l1 && (w && k && c) : Bool}, e1: {l1 == True{} : Bool}, ew: {w == True{} : Bool}, ek: {k == True{} : Bool}) -> {S.bool_same(X, c) == True{} : Bool}:
  match l1 w k:
    case True{} True{} True{}:
      %Equal.sym(Bool, X, c, eq) : {S.bool_same(_, c) == True{} : Bool}
      LG.bs_refl(c)
    case False{} _ _:
      L.absurd_ft({S.bool_same(X, c) == True{} : Bool}, e1)
    case True{} False{} _:
      L.absurd_ft({S.bool_same(X, c) == True{} : Bool}, ew)
    case True{} True{} False{}:
      L.absurd_ft({S.bool_same(X, c) == True{} : Bool}, ek)

# The three lookup conjuncts of the law, for either scope answer.
def lk3(SR: Bool, +xs: List<&2, T.Fact>, +q: T.Request, +action: T.Action, +kind: T.ResourceType, +within: Maybe<&2, Nat>, +r: Nat, u: {S.unique_ids(0n <> V.candidates(xs)) == True{} : Bool}) -> {S.unique_result(Bool.pick(T.LookupAnswer, SR, T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}, T.LookupNotFound{})) && S.implies(SR && V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), S.bool_same(V.listed_result(Bool.pick(T.LookupAnswer, SR, T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}, T.LookupNotFound{}), r), V.can(xs, q, action, r))) && S.implies(V.listed_result(Bool.pick(T.LookupAnswer, SR, T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}, T.LookupNotFound{}), r), V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)) && V.can(xs, q, action, r)) == True{} : Bool}:
  match SR:
    case False{}:
      {==}
    case True{}:
      Ox.and_true(S.unique_result(T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}) && S.implies(True{} && V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), S.bool_same(V.listed_result(T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}, r), V.can(xs, q, action, r))), S.implies(V.listed_result(T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}, r), V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)) && V.can(xs, q, action, r)), Ox.and_true(S.unique_result(T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}), S.implies(True{} && V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), S.bool_same(V.listed_result(T.Results{V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within)}, r), V.can(xs, q, action, r))), LS.ls_un(0n <> V.candidates(xs), xs, q, action, kind, within, u), L.impl_intro(True{} && V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), S.bool_same(V.listed(V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within), r), V.can(xs, q, action, r)), +h => bs4(V.listed(V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within), r), V.listed(0n <> V.candidates(xs), r), V.within_scope(xs, within, r), Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), V.can(xs, q, action, r), LS.ls_eq(0n <> V.candidates(xs), xs, q, action, kind, within, r), kd_ids(xs, r, kind, L.and_r(V.within_scope(xs, within, r), Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), h)), L.and_l(V.within_scope(xs, within, r), Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), h), L.and_r(V.within_scope(xs, within, r), Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)), h)))), L.impl_intro(V.listed(V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within), r), V.within_scope(xs, within, r) && Nat.is_eq(Tree.node_kind(xs, r), V.type_code(kind)) && V.can(xs, q, action, r), h => L.and_r(V.listed(0n <> V.candidates(xs), r), LS.lc(xs, q, action, kind, within, r), tr(V.listed(V.lookup_scan(0n <> V.candidates(xs), xs, q, action, kind, within), r), V.listed(0n <> V.candidates(xs), r) && LS.lc(xs, q, action, kind, within, r), LS.ls_eq(0n <> V.candidates(xs), xs, q, action, kind, within, r), h))))
