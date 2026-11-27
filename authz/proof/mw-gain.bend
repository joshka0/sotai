import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/exposure.bend as Ex
import ./logic.bend as L
import ./nat.bend as N
import ./facts-lib.bend as FL
import ./sm-walk.bend as SW
import ./ad-lib.bend as AL
import ./cu-lib2.bend as CL2
import ./ph-cnt2.bend as PC2

def hitn(+h: Nat, +r: Nat, +rest: List<&2, Nat>, +before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +q: T.Request, +root: Nat, e: {h == r : Nat}, c: {Tree.alive(before, r) && Tree.beneath(before, root, r) && Bool.not(V.can(before, q, T.Read{}, r)) && V.can(after, q, T.Read{}, r) == True{} : Bool}) -> {(Tree.alive(before, h) && Tree.beneath(before, root, h) && Bool.not(V.can(before, q, T.Read{}, h)) && V.can(after, q, T.Read{}, h)) || Ex.gains_nodes(rest, before, after, q, root) == True{} : Bool}:
  %Equal.sym(Nat, h, r, e) : {(Tree.alive(before, _) && Tree.beneath(before, root, _) && Bool.not(V.can(before, q, T.Read{}, _)) && V.can(after, q, T.Read{}, _)) || Ex.gains_nodes(rest, before, after, q, root) == True{} : Bool}
  L.or_true_l(Tree.alive(before, r) && Tree.beneath(before, root, r) && Bool.not(V.can(before, q, T.Read{}, r)) && V.can(after, q, T.Read{}, r), Ex.gains_nodes(rest, before, after, q, root), c)

# A gained reader on a listed node is a node gain.
def gn_of(ids: List<&2, Nat>, +before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +q: T.Request, +root: Nat, +r: Nat, l: {V.listed(ids, r) == True{} : Bool}, +c: {Tree.alive(before, r) && Tree.beneath(before, root, r) && Bool.not(V.can(before, q, T.Read{}, r)) && V.can(after, q, T.Read{}, r) == True{} : Bool}) -> {Ex.gains_nodes(ids, before, after, q, root) == True{} : Bool}:
  match ids:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, l)
    case +h <> +rest:
      FL.or_elim(Nat.is_eq(h, r), V.listed(rest, r), {(Tree.alive(before, h) && Tree.beneath(before, root, h) && Bool.not(V.can(before, q, T.Read{}, h)) && V.can(after, q, T.Read{}, h)) || Ex.gains_nodes(rest, before, after, q, root) == True{} : Bool}, l, x => hitn(h, r, rest, before, after, q, root, N.eq_of_is_eq(h, r, x), c), y => L.or_true_r2(Tree.alive(before, h) && Tree.beneath(before, root, h) && Bool.not(V.can(before, q, T.Read{}, h)) && V.can(after, q, T.Read{}, h), Ex.gains_nodes(rest, before, after, q, root), gn_of(rest, before, after, q, root, r, y, c)))

def ext(-m: Maybe<&2, Nat>, +w: Nat, em: {m == Some{w} : Maybe<&2, Nat>}) -> {F.exists(m) == True{} : Bool}:
  %Equal.sym(Maybe<&2, Nat>, m, Some{w}, em) : {F.exists(_) == True{} : Bool}
  {==}

def pfm(m: Maybe<&2, Nat>, +xs: List<&2, T.Fact>, +r: Nat, em: {F.field(xs, T.Page{}, r) == m : Maybe<&2, Nat>}, e: {Nat.is_eq(F.number(m), 0n) == False{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  match m:
    case None{}:
      L.absurd({V.listed(V.candidates(xs), r) == True{} : Bool}, e)
    case Some{+w}:
      CL2.ex_listed(xs, T.Page{}, r, ext(F.field(xs, T.Page{}, r), w, em), {==})

def pfb(b: Bool, +xs: List<&2, T.Fact>, +r: Nat, eb: {F.exists(F.field(xs, T.Folder{}, r)) == b : Bool}, e: {Nat.is_eq(F.number(Bool.pick(Maybe<&2, Nat>, b, F.field(xs, T.Folder{}, r), F.field(xs, T.Page{}, r))), 0n) == False{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  match b:
    case True{}:
      CL2.ex_listed(xs, T.Folder{}, r, eb, {==})
    case False{}:
      pfm(F.field(xs, T.Page{}, r), xs, r, {==}, e)

# A node with a parent is a lookup candidate.
def pf(+xs: List<&2, T.Fact>, +r: Nat, e: {Nat.is_eq(Tree.parent(xs, r), 0n) == False{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  pfb(F.exists(F.field(xs, T.Folder{}, r)), xs, r, {==}, e)

def kr(+xs: List<&2, T.Fact>, +r: Nat, rk: {Nat.is_ge(Tree.node_kind(xs, r), 3n) == True{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  FL.or_elim(F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), {V.listed(V.candidates(xs), r) == True{} : Bool}, PC2.k34(Nat.is_eq(r, 0n), F.exists(F.field(xs, T.Space{}, r)), F.exists(F.field(xs, T.Folder{}, r)), F.exists(F.field(xs, T.Page{}, r)), rk), x => CL2.ex_listed(xs, T.Folder{}, r, x, {==}), y => CL2.ex_listed(xs, T.Page{}, r, y, {==}))

def pz(b: Bool, +xs: List<&2, T.Fact>, +root: Nat, +r: Nat, +p: Nat, eb: {Nat.is_eq(Tree.parent(xs, r), 0n) == b : Bool}, anc: {Tree.ancestor(p, xs, root, Tree.parent(xs, r)) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Tree.ancestor(p, xs, root, 0n), SW.an_at(xs, root, p, Tree.parent(xs, r), 0n, N.eq_of_is_eq(Tree.parent(xs, r), 0n, eb), anc), AL.az(p, xs, root, rnz))
    case False{}:
      {==}

def rz(z: Bool, +xs: List<&2, T.Fact>, +root: Nat, +r: Nat, ez: {Nat.is_eq(r, 0n) == z : Bool}, anc: {Bool.pick(Unit -> Bool, z, u => False{}, u => Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, Tree.parent(xs, r)))(Unit{}) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  match z:
    case True{}:
      L.absurd_ft({V.listed(V.candidates(xs), r) == True{} : Bool}, anc)
    case False{}:
      pf(xs, r, pz(Nat.is_eq(Tree.parent(xs, r), 0n), xs, root, r, List.length(&2, T.Fact, xs), {==}, anc, rnz))

def rc_c(c: Bool, +xs: List<&2, T.Fact>, +root: Nat, +r: Nat, ec: {Nat.is_eq(root, r) == c : Bool}, bn: {c || Bool.pick(Unit -> Bool, Nat.is_eq(r, 0n), u => False{}, u => Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, Tree.parent(xs, r)))(Unit{}) == True{} : Bool}, rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  match c:
    case True{}:
      %N.eq_of_is_eq(root, r, ec) : {V.listed(V.candidates(xs), _) == True{} : Bool}
      kr(xs, root, rk)
    case False{}:
      rz(Nat.is_eq(r, 0n), xs, root, r, {==}, bn, rnz)

# A node beneath a folder or page root is a lookup candidate.
def rc(+xs: List<&2, T.Fact>, +root: Nat, +r: Nat, bn: {Tree.beneath(xs, root, r) == True{} : Bool}, rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rnz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {V.listed(V.candidates(xs), r) == True{} : Bool}:
  rc_c(Nat.is_eq(root, r), xs, root, r, {==}, bn, rk, rnz)
