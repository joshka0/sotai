import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/anonymous.bend as Anon
import ./logic.bend as L
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./ap-lib.bend as AP
import ./lm-gw.bend as LG

# Space lookup reads only node facts.
def so_eqF(f: Nat, +ys: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +id: Nat, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}) -> {Tree.space_of(f, ys, id) == Tree.space_of(f, xs, id) : Nat}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      %Equal.sym(Nat, Tree.node_kind(ys, id), Tree.node_kind(xs, id), AP.kd_eq(ys, xs, id, frT)) : {Bool.pick(Unit -> Nat, Nat.is_eq(_, 2n) || Nat.is_eq(id, 0n), u => id, u => Tree.space_of(p, ys, Tree.parent(ys, id)))(Unit{}) == Tree.space_of(1n+p, xs, id) : Nat}
      %Equal.sym(Nat, Tree.parent(ys, id), Tree.parent(xs, id), AP.pa_eq(ys, xs, id, frT)) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || Nat.is_eq(id, 0n), u => id, u => Tree.space_of(p, ys, _))(Unit{}) == Tree.space_of(1n+p, xs, id) : Nat}
      %Equal.sym(Nat, Tree.space_of(p, ys, Tree.parent(xs, id)), Tree.space_of(p, xs, Tree.parent(xs, id)), so_eqF(p, ys, xs, Tree.parent(xs, id), frT)) : {Bool.pick(Unit -> Nat, Nat.is_eq(Tree.node_kind(xs, id), 2n) || Nat.is_eq(id, 0n), u => id, u => _)(Unit{}) == Tree.space_of(1n+p, xs, id) : Nat}
      {==}

def sfc(c: Bool, +id: Nat, -a: Nat, -b: Nat, nz: {Nat.is_gt(Bool.pick(Unit -> Nat, c, u => id, u => b)(Unit{}), 0n) == True{} : Bool}, ih: {Nat.is_gt(b, 0n) == True{} : Bool} -> {a == b : Nat}) -> {Bool.pick(Unit -> Nat, c, u => id, u => a)(Unit{}) == Bool.pick(Unit -> Nat, c, u => id, u => b)(Unit{}) : Nat}:
  match c:
    case True{}:
      {==}
    case False{}:
      ih(nz)

# Once found, a space stays found with more fuel.
def so_fuel(f: Nat, k: Nat, +L0: List<&2, T.Fact>, +id: Nat, ge: {Nat.is_ge(k, f) == True{} : Bool}, nz: {Nat.is_gt(Tree.space_of(f, L0, id), 0n) == True{} : Bool}) -> {Tree.space_of(k, L0, id) == Tree.space_of(f, L0, id) : Nat}:
  match f k:
    case 0n _:
      L.absurd_ft({Tree.space_of(k, L0, id) == 0n : Nat}, nz)
    case 1n+p 0n:
      L.absurd_ft({0n == Tree.space_of(1n+p, L0, id) : Nat}, ge)
    case 1n+(+p) 1n+(+q):
      sfc(Nat.is_eq(Tree.node_kind(L0, id), 2n) || Nat.is_eq(id, 0n), id, Tree.space_of(q, L0, Tree.parent(L0, id)), Tree.space_of(p, L0, Tree.parent(L0, id)), nz, x => so_fuel(p, q, L0, Tree.parent(L0, id), ge, x))

# Public paths read only publication, restriction and node facts.
def pp_eqF(f: Nat, +ys: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +id: Nat, +frPR: {P.proj([16n, 17n], ys) == P.proj([16n, 17n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}) -> {Anon.public_path(f, ys, id) == Anon.public_path(f, xs, id) : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      %Equal.sym(Bool, F.has(ys, T.Fact{T.Published{}, id, 0n, 0n}), F.has(xs, T.Fact{T.Published{}, id, 0n, 0n}), LG.has_eq([16n, 17n], ys, xs, T.Fact{T.Published{}, id, 0n, 0n}, {==}, frPR)) : {_ || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.has(ys, T.Fact{T.Restricted{}, id, 0n, 0n}), u => False{}, u => Anon.public_path(p, ys, Tree.parent(ys, id)))(Unit{}) == Anon.public_path(1n+p, xs, id) : Bool}
      %Equal.sym(Bool, F.has(ys, T.Fact{T.Restricted{}, id, 0n, 0n}), F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), LG.has_eq([16n, 17n], ys, xs, T.Fact{T.Restricted{}, id, 0n, 0n}, {==}, frPR)) : {F.has(xs, T.Fact{T.Published{}, id, 0n, 0n}) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || _, u => False{}, u => Anon.public_path(p, ys, Tree.parent(ys, id)))(Unit{}) == Anon.public_path(1n+p, xs, id) : Bool}
      %Equal.sym(Nat, Tree.parent(ys, id), Tree.parent(xs, id), AP.pa_eq(ys, xs, id, frT)) : {F.has(xs, T.Fact{T.Published{}, id, 0n, 0n}) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), u => False{}, u => Anon.public_path(p, ys, _))(Unit{}) == Anon.public_path(1n+p, xs, id) : Bool}
      %Equal.sym(Bool, Anon.public_path(p, ys, Tree.parent(xs, id)), Anon.public_path(p, xs, Tree.parent(xs, id)), pp_eqF(p, ys, xs, Tree.parent(xs, id), frPR, frT)) : {F.has(xs, T.Fact{T.Published{}, id, 0n, 0n}) || Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), u => False{}, u => _)(Unit{}) == Anon.public_path(1n+p, xs, id) : Bool}
      {==}

def ppc(c: Bool, -a: Bool, -b: Bool, y: {Bool.pick(Unit -> Bool, c, u => False{}, u => b)(Unit{}) == True{} : Bool}, ih: {b == True{} : Bool} -> {a == True{} : Bool}) -> {Bool.pick(Unit -> Bool, c, u => False{}, u => a)(Unit{}) == True{} : Bool}:
  match c:
    case True{}:
      L.absurd_ft({False{} == True{} : Bool}, y)
    case False{}:
      ih(y)

# More fuel never loses a public path.
def pp_fuel(f: Nat, k: Nat, +L0: List<&2, T.Fact>, +id: Nat, ge: {Nat.is_ge(k, f) == True{} : Bool}, e: {Anon.public_path(f, L0, id) == True{} : Bool}) -> {Anon.public_path(k, L0, id) == True{} : Bool}:
  match f k:
    case 0n _:
      L.absurd_ft({Anon.public_path(k, L0, id) == True{} : Bool}, e)
    case 1n+p 0n:
      L.absurd_ft({False{} == True{} : Bool}, ge)
    case 1n+(+p) 1n+(+q):
      FL.or_elim(F.flag(L0, T.Published{}, id), Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), u => False{}, u => Anon.public_path(p, L0, Tree.parent(L0, id)))(Unit{}), {Anon.public_path(1n+q, L0, id) == True{} : Bool}, e, x => L.or_true_l(F.flag(L0, T.Published{}, id), Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), u => False{}, u => Anon.public_path(q, L0, Tree.parent(L0, id)))(Unit{}), x), y => L.or_true_r2(F.flag(L0, T.Published{}, id), Bool.pick(Unit -> Bool, Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), u => False{}, u => Anon.public_path(q, L0, Tree.parent(L0, id)))(Unit{}), ppc(Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), Anon.public_path(q, L0, Tree.parent(L0, id)), Anon.public_path(p, L0, Tree.parent(L0, id)), y, z => pp_fuel(p, q, L0, Tree.parent(L0, id), ge, z))))
