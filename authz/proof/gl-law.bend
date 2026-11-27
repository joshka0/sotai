import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../kernel/grants-view.bend as GV
import ../laws/support.bend as S
import ../laws/view-contracts.bend as ViewContracts
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./proj.bend as P
import ./inv-users-new.bend as UN
import ./ni-lib3.bend as NL3
import ./gk.bend as GK
import ./uq-lib.bend as U
import ./uq-reach.bend as UR
import ./gl-lib.bend as GL

def gv_no(+t: List<&2, T.Fact>, +id: Nat, +x: T.Fact, e: {F.has(t, x) == False{} : Bool}) -> {F.has(GV.grants(t, id), x) == False{} : Bool}:
  %Equal.sym(Bool, F.has(GV.grants(t, id), x), F.has(t, x) && GL.keep_gv(id, x), GL.has_gv(t, id, x)) : {_ == False{} : Bool}
  L.and_false_l(F.has(t, x), GL.keep_gv(id, x), e)

def uf_pick(c: Bool, +r: T.Relation, +o: Nat, +u: Nat, +v: Nat, +t: List<&2, T.Fact>, +id: Nat, ec: {Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})) == c : Bool}, hd: {Bool.not(P.in_fact(GK.GC(), T.Fact{r, o, u, v})) || U.nk(True{}, t, T.Fact{r, o, u, v}) == True{} : Bool}, ih: {ViewContracts.unique_facts(GV.grants(t, id)) == True{} : Bool}) -> {ViewContracts.unique_facts(List.filter.put(T.Fact, T.Fact{r, o, u, v}, GV.grants(t, id), c)) == True{} : Bool}:
  match c:
    case True{}:
      +nh = GL.nk_nh(t, T.Fact{r, o, u, v}, NL3.ont(P.in_fact(GK.GC(), T.Fact{r, o, u, v}), U.nk(True{}, t, T.Fact{r, o, u, v}), hd, GL.kin(r, o, u, v, L.and_r(Nat.is_eq(o, id), (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})), ec))))
      Ox.and_true(Bool.not(F.has(GV.grants(t, id), T.Fact{r, o, u, v})), ViewContracts.unique_facts(GV.grants(t, id)), L.not_false(F.has(GV.grants(t, id), T.Fact{r, o, u, v}), gv_no(t, id, T.Fact{r, o, u, v}, nh)), ih)
    case False{}:
      ih

def uf(xs: List<&2, T.Fact>, +id: Nat, e: {U.uq(True{}, GK.GC(), xs) == True{} : Bool}) -> {ViewContracts.unique_facts(GV.grants(xs, id)) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +e2 = e
      uf_pick(Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})), r, o, u, v, t, id, {==}, L.and_l(Bool.not(P.in_fact(GK.GC(), T.Fact{r, o, u, v})) || U.nk(True{}, t, T.Fact{r, o, u, v}), U.uq(True{}, GK.GC(), t), e2), uf(t, id, L.and_r(Bool.not(P.in_fact(GK.GC(), T.Fact{r, o, u, v})) || U.nk(True{}, t, T.Fact{r, o, u, v}), U.uq(True{}, GK.GC(), t), e2)))

def allin(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>) -> Bool:
  match scan:
    case Nil{}:
      True{}
    case +h <> t:
      F.has(xs, h) && allin(t, xs)

def allin_cons(t: List<&2, T.Fact>, +L0: List<&2, T.Fact>, +h: T.Fact, e: {allin(t, L0) == True{} : Bool}) -> {allin(t, h <> L0) == True{} : Bool}:
  match t:
    case Nil{}:
      {==}
    case +x <> +t2:
      +e2 = e
      Ox.and_true(F.has(h <> L0, x), allin(t2, h <> L0), L.or_true_r2(F.fact_eq(h, x), F.has(L0, x), L.and_l(F.has(L0, x), allin(t2, L0), e2)), allin_cons(t2, L0, h, L.and_r(F.has(L0, x), allin(t2, L0), e2)))

def allin_self(xs: List<&2, T.Fact>) -> {allin(xs, xs) == True{} : Bool}:
  match xs:
    case Nil{}:
      {==}
    case +h <> +t:
      Ox.and_true(F.has(h <> t, h), allin(t, h <> t), UN.has_head(h, t), allin_cons(t, t, h, allin_self(t)))

def rg_pick(c: Bool, +r: T.Relation, +o: Nat, +u: Nat, +v: Nat, -t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +id: Nat, ec: {Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})) == c : Bool}, hm: {F.has(xs, T.Fact{r, o, u, v}) == True{} : Bool}, ih: {ViewContracts.real_grants(GV.grants(t, id), xs, id) == True{} : Bool}) -> {ViewContracts.real_grants(List.filter.put(T.Fact, T.Fact{r, o, u, v}, GV.grants(t, id), c), xs, id) == True{} : Bool}:
  match c:
    case True{}:
      Ox.and_true(ViewContracts.grant_on(xs, id, T.Fact{r, o, u, v}), ViewContracts.real_grants(GV.grants(t, id), xs, id), Ox.and_true(Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})), F.has(xs, T.Fact{r, o, u, v}), ec, hm), ih)
    case False{}:
      ih

def rg(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +id: Nat, a: {allin(scan, xs) == True{} : Bool}) -> {ViewContracts.real_grants(GV.grants(scan, id), xs, id) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +u, +v} <> +t:
      +a2 = a
      rg_pick(Nat.is_eq(o, id) && (F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{})), r, o, u, v, t, xs, id, {==}, L.and_l(F.has(xs, T.Fact{r, o, u, v}), allin(t, xs), a2), rg(t, xs, id, L.and_r(F.has(xs, T.Fact{r, o, u, v}), allin(t, xs), a2)))
