import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as DIR
import ../laws/support.bend as S
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./gl-law.bend as GLL
import ./dk-scan.bend as DS
import ./dk-ma.bend as MA

def mk_t(+rel: T.Relation, +r: Nat, +who: Nat, +rank: Nat, +D: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat, K: Bool, ec: {Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})) == K : Bool}, hm: {F.has(xs, T.Fact{rel, r, who, rank}) == True{} : Bool}, ih: {S.manager_assignments_valid(D, xs, space) == True{} : Bool}) -> {S.manager_assignments_valid(List.filter.put(T.Fact, T.Fact{rel, r, who, rank}, D, K), xs, space) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(S.manager_assignment(xs, space, T.Fact{rel, r, who, rank}), S.manager_assignments_valid(D, xs, space), MA.ma_of(rel, r, who, rank, xs, space, ec, hm), ih)
    case False{}:
      ih

def mav(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +space: Nat, ai: {GLL.allin(scan, xs) == True{} : Bool}) -> {S.manager_assignments_valid(DIR.managers(scan, xs, space), xs, space) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +r, +who, +rank} <> +t:
      +ai2 = ai
      mk_t(rel, r, who, rank, DIR.managers(t, xs, space), xs, space, Nat.is_eq(r, space) && Nat.is_eq(rank, T.manager()) && DIR.active_assignment(xs, T.Fact{rel, r, who, rank}) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{})), {==}, L.and_l(F.has(xs, T.Fact{rel, r, who, rank}), GLL.allin(t, xs), ai2), mav(t, xs, space, L.and_r(F.has(xs, T.Fact{rel, r, who, rank}), GLL.allin(t, xs), ai2)))

def md_pick(si: Bool, +xs: List<&2, T.Fact>, +id: Nat) -> {S.manager_assignments_valid(Bool.pick(List<&2, T.Fact>, si, DIR.managers(xs, xs, id), Nil{}), xs, id) == True{} : Bool}:
  match si:
    case True{}:
      mav(xs, xs, id, GLL.allin_self(xs))
    case False{}:
      {==}

def md_k(+id: Nat, +rest: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, K: Bool, ih: {S.metadata_valid(DIR.scan(rest, xs, req), xs) == True{} : Bool}) -> {S.metadata_valid(List.filter.put(T.SpaceInfo, T.SpaceInfo{id, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, id), Nil{})}, DIR.scan(rest, xs, req), K), xs) == True{} : Bool}:
  match K:
    case True{}:
      Ox.and_true(S.manager_assignments_valid(Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, id), Nil{}), xs, id), S.metadata_valid(DIR.scan(rest, xs, req), xs), md_pick(V.signed_in(xs, req), xs, id), ih)
    case False{}:
      ih

# Every directory entry carries valid manager assignments only.
def md(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request) -> {S.metadata_valid(DIR.scan(ids, xs, req), xs) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      md_k(id, rest, xs, req, DS.dc(xs, req, id), md(rest, xs, req))

def nm_k(si: Bool, +id: Nat, +rest: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, K: Bool, es: {si == False{} : Bool}, ih: {S.no_manager_metadata(DIR.scan(rest, xs, req)) == True{} : Bool}) -> {S.no_manager_metadata(List.filter.put(T.SpaceInfo, T.SpaceInfo{id, Bool.pick(List<&2, T.Fact>, si, DIR.managers(xs, xs, id), Nil{})}, DIR.scan(rest, xs, req), K)) == True{} : Bool}:
  match si:
    case True{}:
      L.absurd({S.no_manager_metadata(List.filter.put(T.SpaceInfo, T.SpaceInfo{id, DIR.managers(xs, xs, id)}, DIR.scan(rest, xs, req), K)) == True{} : Bool}, es)
    case False{}:
      match K:
        case True{}:
          ih
        case False{}:
          ih

# Without a signed-in caller no entry names a manager.
def nm(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +e: {V.signed_in(xs, req) == False{} : Bool}) -> {S.no_manager_metadata(DIR.scan(ids, xs, req)) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      nm_k(V.signed_in(xs, req), id, rest, xs, req, DS.dc(xs, req, id), e, nm(rest, xs, req, e))
