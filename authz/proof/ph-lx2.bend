import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ./logic.bend as L
import ./ph-df.bend as PD
import ./ph-lx.bend as PX

def k3a(b1: Bool, b2: Bool, b3: Bool, b4: Bool, e: {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}) -> {b1 || b2 == False{} : Bool}:
  match b1 b2 b3 b4:
    case True{} True{} True{} True{}:
      L.absurd_ft({True{} || True{} == False{} : Bool}, e)
    case True{} True{} True{} False{}:
      L.absurd_ft({True{} || True{} == False{} : Bool}, e)
    case True{} True{} False{} True{}:
      L.absurd_ft({True{} || True{} == False{} : Bool}, e)
    case True{} True{} False{} False{}:
      L.absurd_ft({True{} || True{} == False{} : Bool}, e)
    case True{} False{} True{} True{}:
      L.absurd_ft({True{} || False{} == False{} : Bool}, e)
    case True{} False{} True{} False{}:
      L.absurd_ft({True{} || False{} == False{} : Bool}, e)
    case True{} False{} False{} True{}:
      L.absurd_ft({True{} || False{} == False{} : Bool}, e)
    case True{} False{} False{} False{}:
      L.absurd_ft({True{} || False{} == False{} : Bool}, e)
    case False{} True{} True{} True{}:
      L.absurd_ft({False{} || True{} == False{} : Bool}, e)
    case False{} True{} True{} False{}:
      L.absurd_ft({False{} || True{} == False{} : Bool}, e)
    case False{} True{} False{} True{}:
      L.absurd_ft({False{} || True{} == False{} : Bool}, e)
    case False{} True{} False{} False{}:
      L.absurd_ft({False{} || True{} == False{} : Bool}, e)
    case False{} False{} True{} True{}:
      {==}
    case False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.absurd_ft({False{} || False{} == False{} : Bool}, e)

def k3_of(b1: Bool, b2: Bool, b3: Bool, b4: Bool, gt: {Nat.is_gt(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 0n) == True{} : Bool}, nt: {b1 || Nat.is_eq(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 2n) == False{} : Bool}) -> {Nat.is_ge(Bool.pick(Nat, b1, 1n, Bool.pick(Nat, b2, 2n, Bool.pick(Nat, b3, 3n, Bool.pick(Nat, b4, 4n, 0n)))), 3n) == True{} : Bool}:
  match b1 b2 b3 b4:
    case True{} True{} True{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, True{}, 3n, Bool.pick(Nat, True{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} True{} True{} False{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, True{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} True{} False{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, True{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} True{} False{} False{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} False{} True{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, False{}, 2n, Bool.pick(Nat, True{}, 3n, Bool.pick(Nat, True{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} False{} True{} False{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, False{}, 2n, Bool.pick(Nat, True{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} False{} False{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, False{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, True{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case True{} False{} False{} False{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, True{}, 1n, Bool.pick(Nat, False{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case False{} True{} True{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, False{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, True{}, 3n, Bool.pick(Nat, True{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case False{} True{} True{} False{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, False{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, True{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case False{} True{} False{} True{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, False{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, True{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case False{} True{} False{} False{}:
      L.absurd({Nat.is_ge(Bool.pick(Nat, False{}, 1n, Bool.pick(Nat, True{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, nt)
    case False{} False{} True{} True{}:
      {==}
    case False{} False{} True{} False{}:
      {==}
    case False{} False{} False{} True{}:
      {==}
    case False{} False{} False{} False{}:
      L.absurd_ft({Nat.is_ge(Bool.pick(Nat, False{}, 1n, Bool.pick(Nat, False{}, 2n, Bool.pick(Nat, False{}, 3n, Bool.pick(Nat, False{}, 4n, 0n)))), 3n) == True{} : Bool}, gt)

# The removed node has no kind left.
def kd_x(+L0: List<&2, T.Fact>, +x: Nat, k3: {Nat.is_ge(Tree.node_kind(L0, x), 3n) == True{} : Bool}) -> {Tree.node_kind(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), x) == 0n : Nat}:
  +ab = k3a(Nat.is_eq(x, 0n), F.exists(F.field(L0, T.Space{}, x)), F.exists(F.field(L0, T.Folder{}, x)), F.exists(F.field(L0, T.Page{}, x)), k3)
  %Equal.sym(Bool, Nat.is_eq(x, 0n), False{}, L.or_false_l(Nat.is_eq(x, 0n), F.exists(F.field(L0, T.Space{}, x)), ab)) : {Bool.pick(Nat, _, 1n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Space{}, x)), 2n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x)), 4n, 0n)))) == 0n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Space{}, x), F.field(F.drop_field(L0, T.Folder{}, x), T.Space{}, x), PD.field_df(F.drop_field(L0, T.Folder{}, x), T.Page{}, x, T.Space{}, x, {==})) : {Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x)), 4n, 0n))) == 0n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(L0, T.Folder{}, x), T.Space{}, x), F.field(L0, T.Space{}, x), PD.field_df(L0, T.Folder{}, x, T.Space{}, x, {==})) : {Bool.pick(Nat, F.exists(_), 2n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x)), 4n, 0n))) == 0n : Nat}
  %Equal.sym(Bool, F.exists(F.field(L0, T.Space{}, x)), False{}, L.or_false_r(Nat.is_eq(x, 0n), F.exists(F.field(L0, T.Space{}, x)), ab)) : {Bool.pick(Nat, _, 2n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, x)), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x)), 4n, 0n))) == 0n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Folder{}, x), F.field(F.drop_field(L0, T.Folder{}, x), T.Folder{}, x), PD.field_df(F.drop_field(L0, T.Folder{}, x), T.Page{}, x, T.Folder{}, x, {==})) : {Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x)), 4n, 0n)) == 0n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(L0, T.Folder{}, x), T.Folder{}, x), None{}, PX.field_dfself(L0, T.Folder{}, x)) : {Bool.pick(Nat, F.exists(_), 3n, Bool.pick(Nat, F.exists(F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x)), 4n, 0n)) == 0n : Nat}
  %Equal.sym(Maybe<&2, Nat>, F.field(F.drop_field(F.drop_field(L0, T.Folder{}, x), T.Page{}, x), T.Page{}, x), None{}, PX.field_dfself(F.drop_field(L0, T.Folder{}, x), T.Page{}, x)) : {Bool.pick(Nat, F.exists(_), 4n, 0n) == 0n : Nat}
  {==}
