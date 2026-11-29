import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ./logic.bend as L
import ./nat.bend as N
import ./proj.bend as P
import ./ap-lib.bend as AP
import ./lm-gw.bend as LG
import ./lm-dir.bend as LD

def tr_ge(-a: Nat, -b: Nat, -c: Nat, eq: {a == b : Nat}, e: {Nat.is_ge(b, c) == True{} : Bool}) -> {Nat.is_ge(a, c) == True{} : Bool}:
  %Equal.sym(Nat, a, b, eq) : {Nat.is_ge(_, c) == True{} : Bool}
  e

def dd(+xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +id: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}) -> {Nat.is_ge(Roles.direct(ys, ys, u, id), Roles.direct(xs, xs, u, id)) == True{} : Bool}:
  tr_ge(Roles.direct(ys, ys, u, id), Roles.direct(xs, ys, u, id), Roles.direct(xs, xs, u, id), LD.d_eq(ys, xs, ys, u, id, fr14), LD.d_up(xs, xs, ys, u, id, frG, len))

def pm(c: Bool, -a: Nat, -b: Nat, ih: {Nat.is_ge(a, b) == True{} : Bool}) -> {Nat.is_ge(Bool.pick(Unit -> Nat, c, x => 0n, x => a)(Unit{}), Bool.pick(Unit -> Nat, c, x => 0n, x => b)(Unit{})) == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      ih

# Unrelated facts never lower an inherited role at the same fuel.
def inh_up(f: Nat, +xs: List<&2, T.Fact>, +ys: List<&2, T.Fact>, +u: Nat, +id: Nat, +frG: {P.proj(LG.GW(), ys) == P.proj(LG.GW(), xs) : List<&2, T.Fact>}, +fr14: {P.proj([14n, 15n], ys) == P.proj([14n, 15n], xs) : List<&2, T.Fact>}, +frR: {P.proj([16n], ys) == P.proj([16n], xs) : List<&2, T.Fact>}, +frT: {P.proj(AP.TRC(), ys) == P.proj(AP.TRC(), xs) : List<&2, T.Fact>}, +len: {Nat.is_ge(List.length(&2, T.Fact, ys), List.length(&2, T.Fact, xs)) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(f, ys, u, id), Roles.inherited(f, xs, u, id)) == True{} : Bool}:
  match f:
    case 0n:
      {==}
    case 1n+(+p):
      %Equal.sym(Bool, F.has(ys, T.Fact{T.Restricted{}, id, 0n, 0n}), F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), LG.has_eq([16n], ys, xs, T.Fact{T.Restricted{}, id, 0n, 0n}, {==}, frR)) : {Nat.is_ge(Nat.max(Roles.direct(ys, ys, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || _, x => 0n, x => Roles.inherited(p, ys, u, Tree.parent(ys, id)))(Unit{})), Roles.inherited(1n+p, xs, u, id)) == True{} : Bool}
      %Equal.sym(Nat, Tree.parent(ys, id), Tree.parent(xs, id), AP.pa_eq(ys, xs, id, frT)) : {Nat.is_ge(Nat.max(Roles.direct(ys, ys, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), x => 0n, x => Roles.inherited(p, ys, u, _))(Unit{})), Roles.inherited(1n+p, xs, u, id)) == True{} : Bool}
      LD.max_mono(Roles.direct(xs, xs, u, id), Roles.direct(ys, ys, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), x => 0n, x => Roles.inherited(p, xs, u, Tree.parent(xs, id)))(Unit{}), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), x => 0n, x => Roles.inherited(p, ys, u, Tree.parent(xs, id)))(Unit{}), dd(xs, ys, u, id, frG, fr14, len), pm(Nat.is_eq(id, 0n) || F.has(xs, T.Fact{T.Restricted{}, id, 0n, 0n}), Roles.inherited(p, ys, u, Tree.parent(xs, id)), Roles.inherited(p, xs, u, Tree.parent(xs, id)), inh_up(p, xs, ys, u, Tree.parent(xs, id), frG, fr14, frR, frT, len)))

# More fuel never lowers an inherited role.
def inh_fuel(f: Nat, k: Nat, +L0: List<&2, T.Fact>, +u: Nat, +id: Nat, ge: {Nat.is_ge(k, f) == True{} : Bool}) -> {Nat.is_ge(Roles.inherited(k, L0, u, id), Roles.inherited(f, L0, u, id)) == True{} : Bool}:
  match f k:
    case 0n _:
      N.ge_zero(Roles.inherited(k, L0, u, id))
    case 1n+p 0n:
      L.absurd_ft({Nat.is_ge(0n, Roles.inherited(1n+p, L0, u, id)) == True{} : Bool}, ge)
    case 1n+(+p) 1n+(+q):
      LD.max_mono(Roles.direct(L0, L0, u, id), Roles.direct(L0, L0, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), x => 0n, x => Roles.inherited(p, L0, u, Tree.parent(L0, id)))(Unit{}), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), x => 0n, x => Roles.inherited(q, L0, u, Tree.parent(L0, id)))(Unit{}), Nat.ge_refl(Roles.direct(L0, L0, u, id)), pm(Nat.is_eq(id, 0n) || F.flag(L0, T.Restricted{}, id), Roles.inherited(q, L0, u, Tree.parent(L0, id)), Roles.inherited(p, L0, u, Tree.parent(L0, id)), inh_fuel(p, q, L0, u, Tree.parent(L0, id), ge)))

def tr_b(-a: Bool, -b: Bool, eq: {a == b : Bool}, e: {b == True{} : Bool}) -> {a == True{} : Bool}:
  %Equal.sym(Bool, a, b, eq) : {_ == True{} : Bool}
  e
