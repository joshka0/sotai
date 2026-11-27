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

def dm_at(+xs: List<&2, T.Fact>, +g: Nat, +h: T.Fact, +x: T.Fact, e: {LI.direct_member(xs, g, h) == True{} : Bool}, he: {F.fact_eq(h, x) == True{} : Bool}) -> {LI.direct_member(xs, g, x) == True{} : Bool}:
  %FL.fact_eq_eq(h, x, he) : {LI.direct_member(xs, g, _) == True{} : Bool}
  e

# A listed member is a direct member.
def mem_dm(L0: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +x: T.Fact, m: {F.has(L0, x) == True{} : Bool}, e: {LI.real_members(L0, xs, g) == True{} : Bool}) -> {LI.direct_member(xs, g, x) == True{} : Bool}:
  match L0:
    case Nil{}:
      L.absurd_ft({LI.direct_member(xs, g, x) == True{} : Bool}, m)
    case +h <> +t:
      +e2 = e
      FL.or_elim(F.fact_eq(h, x), F.has(t, x), {LI.direct_member(xs, g, x) == True{} : Bool}, m, he => dm_at(xs, g, h, x, L.and_l(LI.direct_member(xs, g, h), LI.real_members(t, xs, g), e2), he), hr => mem_dm(t, xs, g, x, hr, L.and_r(LI.direct_member(xs, g, h), LI.real_members(t, xs, g), e2)))

def pm(c: Bool, +L0: List<&2, T.Fact>, +f: T.Fact, +x: T.Fact, +e: {F.has(L0, x) == True{} : Bool}) -> {F.has(Bool.pick(List<&2, T.Fact>, c, F.put(L0, f), L0), x) == True{} : Bool}:
  match c:
    case True{}:
      H.put_mono(L0, f, x, e)
    case False{}:
      e

def ne_step(+rel: T.Relation, +o: Nat, +who: Nat, +v: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +x: T.Fact, eg: {Nat.is_eq(g, 0n) == False{} : Bool}, ih: {F.has(GV.members(rest, xs, g), x) == True{} : Bool}) -> {F.has(GV.members(T.Fact{rel, o, who, v} <> rest, xs, g), x) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(g, 0n), False{}, eg) : {F.has(Bool.pick(List<&2, T.Fact>, _, Bool.pick(List<&2, T.Fact>, F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}), GV.members(rest, xs, g)), Bool.pick(List<&2, T.Fact>, Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), F.put(GV.members(rest, xs, g), T.Fact{rel, o, who, v}), GV.members(rest, xs, g))), x) == True{} : Bool}
  pm(Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), GV.members(rest, xs, g), T.Fact{rel, o, who, v}, x, ih)

def ne_hit(+xr: T.Relation, +xo: Nat, +xw: Nat, +xv: Nat, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, eg: {Nat.is_eq(g, 0n) == False{} : Bool}, c2: {Nat.is_eq(xo, g) && (F.same_relation(xr, T.MemberUser{}) || F.same_relation(xr, T.MemberGroup{})) == True{} : Bool}) -> {F.has(GV.members(T.Fact{xr, xo, xw, xv} <> rest, xs, g), T.Fact{xr, xo, xw, xv}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(g, 0n), False{}, eg) : {F.has(Bool.pick(List<&2, T.Fact>, _, Bool.pick(List<&2, T.Fact>, F.same_relation(xr, T.KnownUser{}) && Sub.active(xs, xo), F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, xo, 0n}), GV.members(rest, xs, g)), Bool.pick(List<&2, T.Fact>, Nat.is_eq(xo, g) && (F.same_relation(xr, T.MemberUser{}) || F.same_relation(xr, T.MemberGroup{})), F.put(GV.members(rest, xs, g), T.Fact{xr, xo, xw, xv}), GV.members(rest, xs, g))), T.Fact{xr, xo, xw, xv}) == True{} : Bool}
  %Equal.sym(Bool, Nat.is_eq(xo, g) && (F.same_relation(xr, T.MemberUser{}) || F.same_relation(xr, T.MemberGroup{})), True{}, c2) : {F.has(Bool.pick(List<&2, T.Fact>, _, F.put(GV.members(rest, xs, g), T.Fact{xr, xo, xw, xv}), GV.members(rest, xs, g)), T.Fact{xr, xo, xw, xv}) == True{} : Bool}
  H.put_self(GV.members(rest, xs, g), T.Fact{xr, xo, xw, xv})
