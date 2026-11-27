import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./order.bend as O
import ./rc-anc.bend as RA
import ./rc-anc2.bend as RA2
import ./rc-inh.bend as RI

def rl(c: Bool, +p: Nat, +xs: List<&2, T.Fact>, +u: Nat, +barrier: Nat, +r: Nat, +id: Nat, ec: {Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id) == c : Bool}, ih: {Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id) == False{} : Bool} -> {Nat.is_le(Roles.inherited(p, xs, u, Tree.parent(xs, id)), S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Unit -> Nat, c, x => 0n, x => Roles.inherited(p, xs, u, Tree.parent(xs, id)))(Unit{}), S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}:
  match c:
    case True{}:
      O.le_zero(S.below_grants(xs, xs, u, barrier, r))
    case False{}:
      ih(ec)

def fl_at(+xs: List<&2, T.Fact>, -a: Nat, -b: Nat, e: {b == a : Nat}, h: {F.flag(xs, T.Restricted{}, b) == True{} : Bool}) -> {F.flag(xs, T.Restricted{}, a) == True{} : Bool}:
  %e : {F.flag(xs, T.Restricted{}, _) == True{} : Bool}
  h

def hb0(+n: Nat) -> {Nat.is_ge(1n+n, Nat.add(1n+n, 0n)) == True{} : Bool}:
  %Equal.sym(Nat, Nat.add(1n+n, 0n), 1n+n, RI.add_z(1n+n)) : {Nat.is_ge(1n+n, _) == True{} : Bool}
  Nat.ge_refl(1n+n)

def nb(b: Bool, +xs: List<&2, T.Fact>, +barrier: Nat, +id: Nat, eb: {Nat.is_eq(barrier, id) == b : Bool}, hr: {F.flag(xs, T.Restricted{}, barrier) == True{} : Bool}, nr: {F.flag(xs, T.Restricted{}, id) == False{} : Bool}) -> {Nat.is_eq(barrier, id) == False{} : Bool}:
  match b:
    case True{}:
      L.clash({Nat.is_eq(barrier, id) == False{} : Bool}, F.flag(xs, T.Restricted{}, id), fl_at(xs, id, barrier, N.eq_of_is_eq(barrier, id, eb), hr), nr)
    case False{}:
      eb

def hb_next(+p: Nat, +j: Nat, +k: Nat, e: {Nat.is_ge(k, Nat.add(1n+p, j)) == True{} : Bool}) -> {Nat.is_ge(k, Nat.add(p, 1n+j)) == True{} : Bool}:
  %Equal.sym(Nat, Nat.add(p, 1n+j), 1n+Nat.add(p, j), RI.add_s(p, j)) : {Nat.is_ge(k, _) == True{} : Bool}
  e

# Inheritance up to a restricted barrier stays within the grants below it.
def inh_le(f: Nat, +xs: List<&2, T.Fact>, +u: Nat, +barrier: Nat, +r: Nat, +j: Nat, +id: Nat, +hj: {Tree.ancestor(1n+j, xs, id, r) == True{} : Bool}, +hf: {Tree.ancestor(f, xs, barrier, id) == True{} : Bool}, +hb: {Nat.is_ge(1n+List.length(&2, T.Fact, xs), Nat.add(f, j)) == True{} : Bool}, +hr: {F.flag(xs, T.Restricted{}, barrier) == True{} : Bool}) -> {Nat.is_le(Roles.inherited(f, xs, u, id), S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}:
  match f:
    case 0n:
      O.le_zero(S.below_grants(xs, xs, u, barrier, r))
    case 1n+(+p):
      O.max_le(Roles.direct(xs, xs, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), x => 0n, x => Roles.inherited(p, xs, u, Tree.parent(xs, id)))(Unit{}), S.below_grants(xs, xs, u, barrier, r), RI.dir_le(xs, xs, u, id, barrier, r, RA.anc_mono(1n+p, 1n+List.length(&2, T.Fact, xs), xs, barrier, id, RI.ge_add_l(1n+p, j, 1n+List.length(&2, T.Fact, xs), hb), hf), RA.anc_mono(1n+j, 1n+List.length(&2, T.Fact, xs), xs, id, r, N.ge_trans(1n+List.length(&2, T.Fact, xs), 1n+Nat.add(p, j), 1n+j, hb, RI.ge_add2(p, j)), hj)), rl(Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), p, xs, u, barrier, r, id, {==}, +h => inh_le(p, xs, u, barrier, r, 1n+j, Tree.parent(xs, id), RA2.anc_par(1n+j, xs, id, r, hj, L.or_false_l(Nat.is_eq(id, 0n), F.flag(xs, T.Restricted{}, id), h)), RA.anc_next(p, xs, barrier, id, hf, nb(Nat.is_eq(barrier, id), xs, barrier, id, {==}, hr, L.or_false_r(Nat.is_eq(id, 0n), F.flag(xs, T.Restricted{}, id), h))), hb_next(p, j, 1n+List.length(&2, T.Fact, xs), hb), hr)))

def inh_top(+xs: List<&2, T.Fact>, +u: Nat, +barrier: Nat, +r: Nat, below: {Tree.beneath(xs, barrier, r) == True{} : Bool}, hr: {F.flag(xs, T.Restricted{}, barrier) == True{} : Bool}) -> {Nat.is_le(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), S.below_grants(xs, xs, u, barrier, r)) == True{} : Bool}:
  inh_le(1n+List.length(&2, T.Fact, xs), xs, u, barrier, r, 0n, r, RA2.refl_anc(0n, xs, r), below, hb0(List.length(&2, T.Fact, xs)), hr)
