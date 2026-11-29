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
import ./has.bend as H
import ./gm-mem3.bend as GM3

def ns(h: T.Fact, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +x: T.Fact, eg: {Nat.is_eq(g, 0n) == False{} : Bool}, ih: {F.has(GV.members(rest, xs, g), x) == True{} : Bool}) -> {F.has(GV.members(h <> rest, xs, g), x) == True{} : Bool}:
  match h:
    case T.Fact{+rel, +o, +who, +v}:
      GM3.ne_step(rel, o, who, v, rest, xs, g, x, eg, ih)

def at_h(+rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, -h: T.Fact, -x: T.Fact, e: {x == h : T.Fact}, k: {F.has(GV.members(x <> rest, xs, g), x) == True{} : Bool}) -> {F.has(GV.members(h <> rest, xs, g), x) == True{} : Bool}:
  %e : {F.has(GV.members(_ <> rest, xs, g), x) == True{} : Bool}
  k

def dmne(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +xr: T.Relation, +xo: Nat, +xw: Nat, +xv: Nat, +eg: {Nat.is_eq(g, 0n) == False{} : Bool}, hx: {F.has(scan, T.Fact{xr, xo, xw, xv}) == True{} : Bool}, +c2: {Nat.is_eq(xo, g) && (F.same_relation(xr, T.MemberUser{}) || F.same_relation(xr, T.MemberGroup{})) == True{} : Bool}) -> {F.has(GV.members(scan, xs, g), T.Fact{xr, xo, xw, xv}) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({F.has(GV.members(Nil{}, xs, g), T.Fact{xr, xo, xw, xv}) == True{} : Bool}, hx)
    case +h <> +rest:
      FL.or_elim(F.fact_eq(h, T.Fact{xr, xo, xw, xv}), F.has(rest, T.Fact{xr, xo, xw, xv}), {F.has(GV.members(h <> rest, xs, g), T.Fact{xr, xo, xw, xv}) == True{} : Bool}, hx, he => at_h(rest, xs, g, h, T.Fact{xr, xo, xw, xv}, Equal.sym(T.Fact, h, T.Fact{xr, xo, xw, xv}, FL.fact_eq_eq(h, T.Fact{xr, xo, xw, xv}, he)), GM3.ne_hit(xr, xo, xw, xv, rest, xs, g, eg, c2)), hr => ns(h, rest, xs, g, T.Fact{xr, xo, xw, xv}, eg, dmne(rest, xs, g, xr, xo, xw, xv, eg, hr, c2)))

def zs(h: T.Fact, +rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +w: Nat, eg: {Nat.is_eq(g, 0n) == True{} : Bool}, ih: {F.has(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}) -> {F.has(GV.members(h <> rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}:
  match h:
    case T.Fact{+rel, +o, +who, +v}:
      %Equal.sym(Bool, Nat.is_eq(g, 0n), True{}, eg) : {F.has(Bool.pick(List<&2, T.Fact>, _, Bool.pick(List<&2, T.Fact>, F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}), GV.members(rest, xs, g)), Bool.pick(List<&2, T.Fact>, Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), F.put(GV.members(rest, xs, g), T.Fact{rel, o, who, v}), GV.members(rest, xs, g))), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}
      GM3.pm(F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}, T.Fact{T.MemberUser{}, 0n, w, 0n}, ih)

def z_hit(+rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +w: Nat, eg: {Nat.is_eq(g, 0n) == True{} : Bool}, aw: {Sub.active(xs, w) == True{} : Bool}) -> {F.has(GV.members(T.Fact{T.KnownUser{}, w, 0n, 0n} <> rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}:
  %Equal.sym(Bool, Nat.is_eq(g, 0n), True{}, eg) : {F.has(Bool.pick(List<&2, T.Fact>, _, Bool.pick(List<&2, T.Fact>, True{} && Sub.active(xs, w), F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}), GV.members(rest, xs, g)), Bool.pick(List<&2, T.Fact>, Nat.is_eq(w, g) && (False{} || False{}), F.put(GV.members(rest, xs, g), T.Fact{T.KnownUser{}, w, 0n, 0n}), GV.members(rest, xs, g))), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}
  %Equal.sym(Bool, Sub.active(xs, w), True{}, aw) : {F.has(Bool.pick(List<&2, T.Fact>, True{} && _, F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}), GV.members(rest, xs, g)), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}
  H.put_self(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n})

def z_at(+rest: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +w: Nat, -h: T.Fact, e: {T.Fact{T.KnownUser{}, w, 0n, 0n} == h : T.Fact}, k: {F.has(GV.members(T.Fact{T.KnownUser{}, w, 0n, 0n} <> rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}) -> {F.has(GV.members(h <> rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}:
  %e : {F.has(GV.members(_ <> rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}
  k

# Everyone lists each active known user.
def dmz(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat, +w: Nat, +eg: {Nat.is_eq(g, 0n) == True{} : Bool}, hk: {F.has(scan, T.Fact{T.KnownUser{}, w, 0n, 0n}) == True{} : Bool}, +aw: {Sub.active(xs, w) == True{} : Bool}) -> {F.has(GV.members(scan, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({F.has(GV.members(Nil{}, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}, hk)
    case +h <> +rest:
      FL.or_elim(F.fact_eq(h, T.Fact{T.KnownUser{}, w, 0n, 0n}), F.has(rest, T.Fact{T.KnownUser{}, w, 0n, 0n}), {F.has(GV.members(h <> rest, xs, g), T.Fact{T.MemberUser{}, 0n, w, 0n}) == True{} : Bool}, hk, he => z_at(rest, xs, g, w, h, Equal.sym(T.Fact, h, T.Fact{T.KnownUser{}, w, 0n, 0n}, FL.fact_eq_eq(h, T.Fact{T.KnownUser{}, w, 0n, 0n}, he)), z_hit(rest, xs, g, w, eg, aw)), hr => zs(h, rest, xs, g, w, eg, dmz(rest, xs, g, w, eg, hr, aw)))
