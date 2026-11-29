import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./nat.bend as N
import ./ts-lib.bend as TS
import ./sm-lib.bend as SM

def kl(b0: Bool, bs: Bool, -b3: Bool, -b4: Bool, ebs: {bs == True{} : Bool}) -> {Nat.is_ge(Bool.pick(Nat, b0, 1n, Bool.pick(Nat, bs, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == False{} : Bool}:
  match b0 bs:
    case True{} _:
      {==}
    case False{} True{}:
      {==}
    case False{} False{}:
      L.absurd_ft({Nat.is_ge(Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)), 3n) == False{} : Bool}, ebs)

def k_lo(+xs: List<&2, T.Fact>, +o: Nat, ex: {F.exists(F.field(xs, T.Space{}, o)) == True{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, o), 3n) == False{} : Bool}:
  kl(Nat.is_eq(o, 0n), F.exists(F.field(xs, T.Space{}, o)), F.exists(F.field(xs, T.Folder{}, o)), F.exists(F.field(xs, T.Page{}, o)), ex)

def k_at(+xs: List<&2, T.Fact>, +root: Nat, +o: Nat, e: {root == o : Nat}, ex: {F.exists(F.field(xs, T.Space{}, o)) == True{} : Bool}) -> {Nat.is_ge(Tree.node_kind(xs, root), 3n) == False{} : Bool}:
  %Equal.sym(Nat, root, o, e) : {Nat.is_ge(Tree.node_kind(xs, _), 3n) == False{} : Bool}
  k_lo(xs, o, ex)

def ne_ro(b: Bool, +xs: List<&2, T.Fact>, +root: Nat, +o: Nat, eb: {Nat.is_eq(root, o) == b : Bool}, ex: {F.exists(F.field(xs, T.Space{}, o)) == True{} : Bool}, rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}) -> {b == False{} : Bool}:
  match b:
    case True{}:
      L.clash({True{} == False{} : Bool}, Nat.is_ge(Tree.node_kind(xs, root), 3n), rk, k_at(xs, root, o, N.eq_of_is_eq(root, o, eb), ex))
    case False{}:
      {==}

def k2of(+xs: List<&2, T.Fact>, +o: Nat, eb0: {Nat.is_eq(o, 0n) == False{} : Bool}, ex: {F.exists(F.field(xs, T.Space{}, o)) == True{} : Bool}) -> {Nat.is_eq(Tree.node_kind(xs, o), 2n) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(o, 0n), False{}, eb0) : {Nat.is_eq(Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(xs, T.Space{}, o)), 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, o)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, o)), 4n, 0n)))), 2n) == True{} : Bool}
  %Equal.sym(Bool, F.exists(F.field(xs, T.Space{}, o)), True{}, ex) : {Nat.is_eq(Bool.pick(Nat, False{}, 1n, Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(F.field(xs, T.Folder{}, o)), 3n, Bool.pick(Nat, F.exists(F.field(xs, T.Page{}, o)), 4n, 0n)))), 2n) == True{} : Bool}
  {==}

def gz_ne(root: Nat, e: {Nat.is_gt(root, 0n) == True{} : Bool}) -> {Nat.is_eq(root, 0n) == False{} : Bool}:
  match root:
    case 0n:
      L.absurd_ft({True{} == False{} : Bool}, e)
    case 1n+k:
      {==}

def az(p: Nat, +xs: List<&2, T.Fact>, +root: Nat, nz: {Nat.is_eq(root, 0n) == False{} : Bool}) -> {Tree.ancestor(p, xs, root, 0n) == False{} : Bool}:
  match p:
    case 0n:
      {==}
    case 1n+q:
      Ox.or_false(Nat.is_eq(root, 0n), False{}, nz, {==})

def pz(b0: Bool, +xs: List<&2, T.Fact>, +root: Nat, +o: Nat, eb0: {Nat.is_eq(o, 0n) == b0 : Bool}, ex: {F.exists(F.field(xs, T.Space{}, o)) == True{} : Bool}, nz: {Nat.is_eq(root, 0n) == False{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Bool.pick(Unit -> Bool, b0, u => False{}, u => Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, Tree.parent(xs, o)))(Unit{}) == False{} : Bool}:
  match b0:
    case True{}:
      {==}
    case False{}:
      %Equal.sym(Nat, Tree.parent(xs, o), 0n, SM.par0(xs, o, k2of(xs, o, eb0, ex), ts)) : {Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, _) == False{} : Bool}
      az(List.length(&2, T.Fact, xs), xs, root, nz)

# A space id is never beneath a folder or page.
def nsb(+xs: List<&2, T.Fact>, +root: Nat, +o: Nat, +ex: {F.exists(F.field(xs, T.Space{}, o)) == True{} : Bool}, rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, rp: {Nat.is_gt(root, 0n) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Tree.beneath(xs, root, o) == False{} : Bool}:
  Ox.or_false(Nat.is_eq(root, o), Bool.pick(Unit -> Bool, Nat.is_eq(o, 0n), u => False{}, u => Tree.ancestor(List.length(&2, T.Fact, xs), xs, root, Tree.parent(xs, o)))(Unit{}), ne_ro(Nat.is_eq(root, o), xs, root, o, {==}, ex, rk), pz(Nat.is_eq(o, 0n), xs, root, o, {==}, ex, gz_ne(root, rp), ts))
