import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/group-views.bend as GV
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H
import ./gl-law.bend as GW

def rk(K: Bool, +h: T.Fact, -D: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, eh: {LI.direct_member(xs, g, h) == True{} : Bool}, ed: {LI.real_members(D, xs, g) == True{} : Bool}) -> {LI.real_members(List.filter.put(T.Fact, h, D, K), xs, g) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(LI.direct_member(xs, g, h), LI.real_members(D, xs, g), eh, ed)
    case False{}:
      ed

def rm_rm(xs0: List<&2, T.Fact>, +f: T.Fact, +xs: List<&2, T.Fact>, +g: Nat, e: {LI.real_members(xs0, xs, g) == True{} : Bool}) -> {LI.real_members(F.remove(xs0, f), xs, g) == True{} : Bool}:
  match xs0:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      rk(Bool.not(F.fact_eq(h, f)), h, F.remove(t, f), xs, g, L.and_l(LI.direct_member(xs, g, h), LI.real_members(t, xs, g), e2), rm_rm(t, f, xs, g, L.and_r(LI.direct_member(xs, g, h), LI.real_members(t, xs, g), e2)))

def rp(c: Bool, +L0: List<&2, T.Fact>, +f: T.Fact, +xs: List<&2, T.Fact>, +g: Nat, ef: {c == True{} : Bool} -> {LI.direct_member(xs, g, f) == True{} : Bool}, +e: {LI.real_members(L0, xs, g) == True{} : Bool}) -> {LI.real_members(Bool.pick(List<&2, T.Fact>, c, F.put(L0, f), L0), xs, g) == True{} : Bool}:
  match c:
    case True{}:
      Ox.and_true(LI.direct_member(xs, g, f), LI.real_members(F.remove(L0, f), xs, g), ef({==}), rm_rm(L0, f, xs, g, e))
    case False{}:
      e

def dm0(+xs: List<&2, T.Fact>, +g: Nat, +o: Nat, eg: {Nat.is_eq(g, 0n) == True{} : Bool}, ao: {Sub.active(xs, o) == True{} : Bool}) -> {LI.direct_member(xs, g, T.Fact{T.MemberUser{}, 0n, o, 0n}) == True{} : Bool}:
  %Equal.sym(Nat, g, 0n, N.eq_of_is_eq(g, 0n, eg)) : {LI.direct_member(xs, _, T.Fact{T.MemberUser{}, 0n, o, 0n}) == True{} : Bool}
  %Equal.sym(Bool, Sub.active(xs, o), True{}, ao) : {True{} && (True{} && True{} && _) == True{} : Bool}
  {==}

def dmh(+xs: List<&2, T.Fact>, +g: Nat, +rel: T.Relation, +o: Nat, +who: Nat, +v: Nat, eg: {Nat.is_eq(g, 0n) == False{} : Bool}, c: {Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})) == True{} : Bool}, hx: {F.has(xs, T.Fact{rel, o, who, v}) == True{} : Bool}) -> {LI.direct_member(xs, g, T.Fact{rel, o, who, v}) == True{} : Bool}:
  +c2 = c
  %Equal.sym(Bool, Nat.is_eq(g, 0n), False{}, eg) : {Nat.is_eq(o, g) && Bool.pick(Bool, _, F.same_relation(rel, T.MemberUser{}) && Nat.is_eq(v, 0n) && Sub.active(xs, who), (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})) && F.has(xs, T.Fact{rel, o, who, v})) == True{} : Bool}
  Ox.and_true(Nat.is_eq(o, g), (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})) && F.has(xs, T.Fact{rel, o, who, v}), L.and_l(Nat.is_eq(o, g), F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{}), c2), Ox.and_true(F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{}), F.has(xs, T.Fact{rel, o, who, v}), L.and_r(Nat.is_eq(o, g), F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{}), c2), hx))

def rstep(b: Bool, +rel: T.Relation, +o: Nat, +who: Nat, +v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, eg: {Nat.is_eq(g, 0n) == b : Bool}, hx: {F.has(xs, T.Fact{rel, o, who, v}) == True{} : Bool}, +ih: {LI.real_members(GV.members(rest, xs, g), xs, g) == True{} : Bool}) -> {LI.real_members(Bool.pick(List<&2, T.Fact>, b, Bool.pick(List<&2, T.Fact>, F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}), GV.members(rest, xs, g)), Bool.pick(List<&2, T.Fact>, Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), F.put(GV.members(rest, xs, g), T.Fact{rel, o, who, v}), GV.members(rest, xs, g))), xs, g) == True{} : Bool}:
  match b:
    case True{}:
      +eg2 = eg
      rp(F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}, xs, g, k => dm0(xs, g, o, eg2, L.and_r(F.same_relation(rel, T.KnownUser{}), Sub.active(xs, o), k)), ih)
    case False{}:
      +eg2 = eg
      +hx2 = hx
      rp(Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), GV.members(rest, xs, g), T.Fact{rel, o, who, v}, xs, g, k => dmh(xs, g, rel, o, who, v, eg2, k, hx2), ih)

# Every listed member is a direct member.
def rm_mem(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, a: {GW.allin(scan, xs) == True{} : Bool}) -> {LI.real_members(GV.members(scan, xs, g), xs, g) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +who, +v} <> +rest:
      +a2 = a
      rstep(Nat.is_eq(g, 0n), rel, o, who, v, rest, xs, g, {==}, L.and_l(F.has(xs, T.Fact{rel, o, who, v}), GW.allin(rest, xs), a2), rm_mem(rest, xs, g, L.and_r(F.has(xs, T.Fact{rel, o, who, v}), GW.allin(rest, xs), a2)))
