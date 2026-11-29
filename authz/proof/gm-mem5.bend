import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/group-views.bend as GV
import ../laws/support.bend as S
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./gm-mem4.bend as GM4

def dh_ne(+xs: List<&2, T.Fact>, +g: Nat, +r: T.Relation, +o: Nat, +w: Nat, +v: Nat, eb: {Nat.is_eq(g, 0n) == False{} : Bool}, e: {LI.direct_member(xs, g, T.Fact{r, o, w, v}) == True{} : Bool}) -> {Nat.is_eq(o, g) && ((F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && F.has(xs, T.Fact{r, o, w, v})) == True{} : Bool}:
  %eb : {Nat.is_eq(o, g) && Bool.pick(Bool, _, F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n) && Sub.active(xs, w), (F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && F.has(xs, T.Fact{r, o, w, v})) == True{} : Bool}
  e

def dh_z(+xs: List<&2, T.Fact>, +g: Nat, +r: T.Relation, +o: Nat, +w: Nat, +v: Nat, eb: {Nat.is_eq(g, 0n) == True{} : Bool}, e: {LI.direct_member(xs, g, T.Fact{r, o, w, v}) == True{} : Bool}) -> {Nat.is_eq(o, g) && (F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n) && Sub.active(xs, w)) == True{} : Bool}:
  %eb : {Nat.is_eq(o, g) && Bool.pick(Bool, _, F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n) && Sub.active(xs, w), (F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && F.has(xs, T.Fact{r, o, w, v})) == True{} : Bool}
  e

def o_z(+o: Nat, +g: Nat, e: {Nat.is_eq(o, g) == True{} : Bool}, g0: {g == 0n : Nat}) -> {o == 0n : Nat}:
  %g0 : {o == _ : Nat}
  N.eq_of_is_eq(o, g, e)

def dh_case(b: Bool, +xs: List<&2, T.Fact>, +g: Nat, +r: T.Relation, +o: Nat, +w: Nat, +v: Nat, eb: {Nat.is_eq(g, 0n) == b : Bool}, e: {LI.direct_member(xs, g, T.Fact{r, o, w, v}) == True{} : Bool}) -> {F.has(GV.members(xs, xs, g), T.Fact{r, o, w, v}) == True{} : Bool}:
  match b:
    case False{}:
      +eb2 = eb
      +d = dh_ne(xs, g, r, o, w, v, eb2, e)
      GM4.dmne(xs, xs, g, r, o, w, v, eb2, L.and_r(F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{}), F.has(xs, T.Fact{r, o, w, v}), L.and_r(Nat.is_eq(o, g), (F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && F.has(xs, T.Fact{r, o, w, v}), d)), Ox.and_true(Nat.is_eq(o, g), F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{}), L.and_l(Nat.is_eq(o, g), (F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && F.has(xs, T.Fact{r, o, w, v}), d), L.and_l(F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{}), F.has(xs, T.Fact{r, o, w, v}), L.and_r(Nat.is_eq(o, g), (F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && F.has(xs, T.Fact{r, o, w, v}), d))))
    case True{}:
      +eb2 = eb
      +d = dh_z(xs, g, r, o, w, v, eb2, e)
      +d1 = L.and_r(Nat.is_eq(o, g), F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n) && Sub.active(xs, w), d)
      +g0 = N.eq_of_is_eq(g, 0n, eb2)
      %Equal.sym(T.Relation, r, T.MemberUser{}, FL.code_inj(r, T.MemberUser{}, N.eq_of_is_eq(F.relation_code(r), F.relation_code(T.MemberUser{}), L.and_l(F.same_relation(r, T.MemberUser{}), Nat.is_eq(v, 0n), L.and_l(F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n), Sub.active(xs, w), d1))))) : {F.has(GV.members(xs, xs, g), T.Fact{_, o, w, v}) == True{} : Bool}
      %Equal.sym(Nat, o, 0n, o_z(o, g, L.and_l(Nat.is_eq(o, g), F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n) && Sub.active(xs, w), d), g0)) : {F.has(GV.members(xs, xs, g), T.Fact{T.MemberUser{}, _, w, v}) == True{} : Bool}
      %Equal.sym(Nat, v, 0n, N.eq_of_is_eq(v, 0n, L.and_r(F.same_relation(r, T.MemberUser{}), Nat.is_eq(v, 0n), L.and_l(F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n), Sub.active(xs, w), d1)))) : {F.has(GV.members(xs, xs, g), T.Fact{T.MemberUser{}, 0n, w, _}) == True{} : Bool}
      +aw = L.and_r(F.same_relation(r, T.MemberUser{}) && Nat.is_eq(v, 0n), Sub.active(xs, w), d1)
      GM4.dmz(xs, xs, g, w, eb2, L.and_l(F.flag(xs, T.KnownUser{}, w), F.flag(xs, T.Active{}, w), L.and_l(F.flag(xs, T.KnownUser{}, w) && F.flag(xs, T.Active{}, w), Bool.not(F.flag(xs, T.SyncDisabled{}, w) || F.flag(xs, T.LocalDisabled{}, w)), aw)), aw)

# A direct member is listed.
def dm_has(+xs: List<&2, T.Fact>, +g: Nat, x: T.Fact, e: {LI.direct_member(xs, g, x) == True{} : Bool}) -> {F.has(GV.members(xs, xs, g), x) == True{} : Bool}:
  match x:
    case T.Fact{+r, +o, +w, +v}:
      dh_case(Nat.is_eq(g, 0n), xs, g, r, o, w, v, {==}, e)

def bs_imp(a: Bool, b: Bool, f: {a == True{} : Bool} -> {b == True{} : Bool}, h: {b == True{} : Bool} -> {a == True{} : Bool}) -> {S.bool_same(a, b) == True{} : Bool}:
  match a b:
    case True{} True{}:
      {==}
    case True{} False{}:
      f({==})
    case False{} True{}:
      h({==})
    case False{} False{}:
      {==}
