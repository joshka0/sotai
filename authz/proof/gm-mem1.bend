import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/group-views.bend as GV
import ../laws/view-contracts.bend as VC
import ../laws/lifecycle-invariants.bend as LI
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./has.bend as H

def rm_self(+xs: List<&2, T.Fact>, +f: T.Fact) -> {F.has(F.remove(xs, f), f) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.remove(xs, f), f), F.has(xs, f) && Bool.not(F.fact_eq(f, f)), H.has_remove(xs, f, f)) : {_ == False{} : Bool}
  %Equal.sym(Bool, F.fact_eq(f, f), True{}, FL.fact_eq_refl(f)) : {F.has(xs, f) && Bool.not(_) == False{} : Bool}
  L.and_false_r(F.has(xs, f), False{}, {==})

def nh_rm(+t: List<&2, T.Fact>, +f: T.Fact, +h: T.Fact, e: {F.has(t, h) == False{} : Bool}) -> {F.has(F.remove(t, f), h) == False{} : Bool}:
  %Equal.sym(Bool, F.has(F.remove(t, f), h), F.has(t, h) && Bool.not(F.fact_eq(h, f)), H.has_remove(t, f, h)) : {_ == False{} : Bool}
  L.and_false_l(F.has(t, h), Bool.not(F.fact_eq(h, f)), e)

def uf_k(K: Bool, +h: T.Fact, +t: List<&2, T.Fact>, +f: T.Fact, nh: {F.has(t, h) == False{} : Bool}, ih: {VC.unique_facts(F.remove(t, f)) == True{} : Bool}) -> {VC.unique_facts(List.filter.put(T.Fact, h, F.remove(t, f), K)) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(Bool.not(F.has(F.remove(t, f), h)), VC.unique_facts(F.remove(t, f)), L.not_false(F.has(F.remove(t, f), h), nh_rm(t, f, h, nh)), ih)
    case False{}:
      ih

def uf_rm(xs: List<&2, T.Fact>, +f: T.Fact, e: {VC.unique_facts(xs) == True{} : Bool}) -> {VC.unique_facts(F.remove(xs, f)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      +e2 = e
      uf_k(Bool.not(F.fact_eq(h, f)), h, t, f, L.not_true(F.has(t, h), L.and_l(Bool.not(F.has(t, h)), VC.unique_facts(t), e2)), uf_rm(t, f, L.and_r(Bool.not(F.has(t, h)), VC.unique_facts(t), e2)))

def uf_put(+xs: List<&2, T.Fact>, +f: T.Fact, +e: {VC.unique_facts(xs) == True{} : Bool}) -> {VC.unique_facts(F.put(xs, f)) == True{} : Bool}:
  Ox.and_true(Bool.not(F.has(F.remove(xs, f), f)), VC.unique_facts(F.remove(xs, f)), L.not_false(F.has(F.remove(xs, f), f), rm_self(xs, f)), uf_rm(xs, f, e))

def up(c: Bool, +L0: List<&2, T.Fact>, +f: T.Fact, +e: {VC.unique_facts(L0) == True{} : Bool}) -> {VC.unique_facts(Bool.pick(List<&2, T.Fact>, c, F.put(L0, f), L0)) == True{} : Bool}:
  match c:
    case True{}:
      uf_put(L0, f, e)
    case False{}:
      e

def up0(c: Bool, -A: List<&2, T.Fact>, -B: List<&2, T.Fact>, ea: {VC.unique_facts(A) == True{} : Bool}, eb: {VC.unique_facts(B) == True{} : Bool}) -> {VC.unique_facts(Bool.pick(List<&2, T.Fact>, c, A, B)) == True{} : Bool}:
  match c:
    case True{}:
      ea
    case False{}:
      eb

# Member lists never repeat a fact.
def uf_mem(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +g: Nat) -> {VC.unique_facts(GV.members(scan, xs, g)) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +who, +v} <> +rest:
      +ih = uf_mem(rest, xs, g)
      up0(Nat.is_eq(g, 0n), Bool.pick(List<&2, T.Fact>, F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), F.put(GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}), GV.members(rest, xs, g)), Bool.pick(List<&2, T.Fact>, Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), F.put(GV.members(rest, xs, g), T.Fact{rel, o, who, v}), GV.members(rest, xs, g)), up(F.same_relation(rel, T.KnownUser{}) && Sub.active(xs, o), GV.members(rest, xs, g), T.Fact{T.MemberUser{}, 0n, o, 0n}, ih), up(Nat.is_eq(o, g) && (F.same_relation(rel, T.MemberUser{}) || F.same_relation(rel, T.MemberGroup{})), GV.members(rest, xs, g), T.Fact{rel, o, who, v}, ih))
