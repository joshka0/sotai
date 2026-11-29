import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as DIR
import ../laws/support.bend as S
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./facts-lib.bend as FL
import ./lk-gen.bend as LG
import ./dk-scan.bend as DS
import ./dk-ma.bend as MA
import ./dk-ma2.bend as MA2

def mp_k(+id: Nat, +rest: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +sp: Nat, +a: T.Fact, K: Bool, b: Bool, eb: {Nat.is_eq(id, sp) == b : Bool}, si: {V.signed_in(xs, req) == True{} : Bool}, hm: {F.has(DIR.managers(xs, xs, sp), a) == True{} : Bool}, l: {V.listed(DIR.ids(List.filter.put(T.SpaceInfo, T.SpaceInfo{id, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, id), Nil{})}, DIR.scan(rest, xs, req), K)), sp) == True{} : Bool}, ih: {V.listed(DIR.ids(DIR.scan(rest, xs, req)), sp) == True{} : Bool} -> {DIR.manager_present(DIR.scan(rest, xs, req), sp, a) == True{} : Bool}) -> {DIR.manager_present(List.filter.put(T.SpaceInfo, T.SpaceInfo{id, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, id), Nil{})}, DIR.scan(rest, xs, req), K), sp, a) == True{} : Bool}:
  match K:
    case True{}:
      match b:
        case True{}:
          %Equal.sym(Nat, id, sp, N.eq_of_is_eq(id, sp, eb)) : {(Nat.is_eq(_, sp) && F.has(Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, _), Nil{}), a)) || DIR.manager_present(DIR.scan(rest, xs, req), sp, a) == True{} : Bool}
          %Equal.sym(Bool, Nat.is_eq(sp, sp), True{}, N.is_eq_refl(sp)) : {(_ && F.has(Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, sp), Nil{}), a)) || DIR.manager_present(DIR.scan(rest, xs, req), sp, a) == True{} : Bool}
          %Equal.sym(Bool, V.signed_in(xs, req), True{}, si) : {(True{} && F.has(Bool.pick(List<&2, T.Fact>, _, DIR.managers(xs, xs, sp), Nil{}), a)) || DIR.manager_present(DIR.scan(rest, xs, req), sp, a) == True{} : Bool}
          L.or_true_l(F.has(DIR.managers(xs, xs, sp), a), DIR.manager_present(DIR.scan(rest, xs, req), sp, a), hm)
        case False{}:
          L.or_true_r2(Nat.is_eq(id, sp) && F.has(Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, id), Nil{}), a), DIR.manager_present(DIR.scan(rest, xs, req), sp, a), ih(LG.or_r_of(Nat.is_eq(id, sp), V.listed(DIR.ids(DIR.scan(rest, xs, req)), sp), eb, l)))
    case False{}:
      ih(l)

# A listed space shows each of its manager assignments to a signed-in caller.
def mp(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +sp: Nat, +a: T.Fact, +si: {V.signed_in(xs, req) == True{} : Bool}, +hm: {F.has(DIR.managers(xs, xs, sp), a) == True{} : Bool}, l: {V.listed(DIR.ids(DIR.scan(ids, xs, req)), sp) == True{} : Bool}) -> {DIR.manager_present(DIR.scan(ids, xs, req), sp, a) == True{} : Bool}:
  match ids:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, l)
    case +id <> +rest:
      mp_k(id, rest, xs, req, sp, a, DS.dc(xs, req, id), Nat.is_eq(id, sp), {==}, si, hm, l, x => mp(rest, xs, req, sp, a, si, hm, x))

def ma_h(+xs: List<&2, T.Fact>, +space: Nat, +h: T.Fact, +a: T.Fact, e: {h == a : T.Fact}, ma: {S.manager_assignment(xs, space, a) == True{} : Bool}) -> {S.manager_assignment(xs, space, h) == True{} : Bool}:
  %Equal.sym(T.Fact, h, a, e) : {S.manager_assignment(xs, space, _) == True{} : Bool}
  ma

def mg_hit(+rel: T.Relation, +r: Nat, +who: Nat, +rank: Nat, +D: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat, +a: T.Fact, K: Bool, ec: {Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})) == K : Bool}, ct: {Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})) == True{} : Bool}, efe: {F.fact_eq(T.Fact{rel, r, who, rank}, a) == True{} : Bool}) -> {F.has(List.filter.put(T.Fact, T.Fact{rel, r, who, rank}, D, K), a) == True{} : Bool}:
  match K:
    case True{}:
      L.or_true_l(F.fact_eq(T.Fact{rel, r, who, rank}, a), F.has(D, a), efe)
    case False{}:
      L.clash({F.has(D, a) == True{} : Bool}, Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})), ct, ec)

def mg_miss(+h: T.Fact, +D: List<&2, T.Fact>, +a: T.Fact, K: Bool, ih: {F.has(D, a) == True{} : Bool}) -> {F.has(List.filter.put(T.Fact, h, D, K), a) == True{} : Bool}:
  match K:
    case True{}:
      L.or_true_r2(F.fact_eq(h, a), F.has(D, a), ih)
    case False{}:
      ih

def mg_k(+rel: T.Relation, +r: Nat, +who: Nat, +rank: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat, +a: T.Fact, K: Bool, ec: {Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})) == K : Bool}, fe: Bool, efe: {F.fact_eq(T.Fact{rel, r, who, rank}, a) == fe : Bool}, hs: {fe || F.has(t, a) == True{} : Bool}, ma: {S.manager_assignment(xs, space, a) == True{} : Bool}, ih: {F.has(t, a) == True{} : Bool} -> {F.has(DIR.managers(t, xs, space), a) == True{} : Bool}) -> {F.has(List.filter.put(T.Fact, T.Fact{rel, r, who, rank}, DIR.managers(t, xs, space), K), a) == True{} : Bool}:
  match fe:
    case True{}:
      +efe2 = efe
      mg_hit(rel, r, who, rank, DIR.managers(t, xs, space), xs, space, a, K, ec, MA2.ma_to(rel, r, who, rank, xs, space, ma_h(xs, space, T.Fact{rel, r, who, rank}, a, FL.fact_eq_eq(T.Fact{rel, r, who, rank}, a, efe2), ma)), efe2)
    case False{}:
      mg_miss(T.Fact{rel, r, who, rank}, DIR.managers(t, xs, space), a, K, ih(hs))

# A valid manager assignment of a space is among its directory managers.
def mg_has(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat, +a: T.Fact, hs: {F.has(scan, a) == True{} : Bool}, +ma: {S.manager_assignment(xs, space, a) == True{} : Bool}) -> {F.has(DIR.managers(scan, xs, space), a) == True{} : Bool}:
  match scan:
    case Nil{}:
      L.absurd_ft({False{} == True{} : Bool}, hs)
    case T.Fact{+rel, +r, +who, +rank} <> +t:
      mg_k(rel, r, who, rank, t, xs, space, a, Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})), {==}, F.fact_eq(T.Fact{rel, r, who, rank}, a), {==}, hs, ma, x => mg_has(t, xs, space, a, x, ma))
