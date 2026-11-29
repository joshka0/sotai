import Base
import ../Kernel.bend as K
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./sets.bend as T
import ./card.bend as C

# Facts about valid inputs.

def len_ids(+xs: List<&2, K.Column>) -> {List.length(&2, Nat, K.ids(xs)) == List.length(&2, K.Column, xs) : Nat}:
  match xs:
    case Nil{}:
      {==}
    case K.Column{id, deps, own} <> +rest:
      %len_ids(rest) : {1n+List.length(&2, Nat, K.ids(rest)) == 1n+_ : Nat}
      {==}

def pick_deps_t(+key: Nat, +id: Nat, +deps: List<&2, Nat>, +other: List<&2, Nat>, c: Bool, +e: {c == True{} : Bool}) -> {Bool.pick(Unit -> List<&2, Nat>, c, u => deps, u => other)(Unit{}) == deps : List<&2, Nat>}:
  match c:
    case True{}:
      {==}
    case False{}:
      L.absurd_ft({Bool.pick(Unit -> List<&2, Nat>, False{}, u => deps, u => other)(Unit{}) == deps : List<&2, Nat>}, e)

def pick_deps_f(+deps: List<&2, Nat>, +other: List<&2, Nat>, c: Bool, +e: {c == False{} : Bool}) -> {Bool.pick(Unit -> List<&2, Nat>, c, u => deps, u => other)(Unit{}) == other : List<&2, Nat>}:
  match c:
    case True{}:
      L.absurd({Bool.pick(Unit -> List<&2, Nat>, True{}, u => deps, u => other)(Unit{}) == other : List<&2, Nat>}, e)
    case False{}:
      {==}

def cv_head(+deps: List<&2, Nat>, +all: List<&2, Nat>, +own: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +v: {Bool.and(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all)) == True{} : Bool}) -> {Bool.and(K.unique(deps), K.subset(deps, all)) == True{} : Bool}:
  L.and_l(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own), L.and_l(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all), v))

def cv_unique(+deps: List<&2, Nat>, +all: List<&2, Nat>, +own: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +v: {Bool.and(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all)) == True{} : Bool}) -> {K.unique(deps) == True{} : Bool}:
  L.and_l(K.unique(deps), K.subset(deps, all), cv_head(deps, all, own, rest, v))

def cv_sub(+deps: List<&2, Nat>, +all: List<&2, Nat>, +own: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +v: {Bool.and(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all)) == True{} : Bool}) -> {K.subset(deps, all) == True{} : Bool}:
  L.and_r(K.unique(deps), K.subset(deps, all), cv_head(deps, all, own, rest, v))

def cv_own(+deps: List<&2, Nat>, +all: List<&2, Nat>, +own: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +v: {Bool.and(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all)) == True{} : Bool}) -> {K.own_valid(own) == True{} : Bool}:
  L.and_r(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own), L.and_l(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all), v))

def cv_rest(+deps: List<&2, Nat>, +all: List<&2, Nat>, +own: Maybe<&2, K.Error>, +rest: List<&2, K.Column>, +v: {Bool.and(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all)) == True{} : Bool}) -> {K.columns_valid(rest, all) == True{} : Bool}:
  L.and_r(Bool.and(Bool.and(K.unique(deps), K.subset(deps, all)), K.own_valid(own)), K.columns_valid(rest, all), v)

# A dependency list of a listed column stays inside the column ids.
def deps_in(+xs: List<&2, K.Column>, +all: List<&2, Nat>, +id: Nat, +v: {K.columns_valid(xs, all) == True{} : Bool}, +h: {K.has(K.ids(xs), id) == True{} : Bool}) -> {K.subset(K.deps_of(xs, id), all) == True{} : Bool}:
  match xs:
    case Nil{}:
      L.absurd_ft({K.subset(K.deps_of(Nil{}, id), all) == True{} : Bool}, h)
    case K.Column{+key, +deps, +own} <> +rest:
      N.eq_dec({K.subset(K.deps_of(K.Column{key, deps, own} <> rest, id), all) == True{} : Bool}, key, id,
        +y => L.subst(List<&2, Nat>, deps, K.deps_of(K.Column{key, deps, own} <> rest, id), w => {K.subset(w, all) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(K.Column{key, deps, own} <> rest, id), deps, pick_deps_t(key, id, deps, K.deps_of(rest, id), Nat.is_eq(key, id), y)), cv_sub(deps, all, own, rest, v)),
        +n => L.subst(List<&2, Nat>, K.deps_of(rest, id), K.deps_of(K.Column{key, deps, own} <> rest, id), w => {K.subset(w, all) == True{} : Bool}, Equal.sym(List<&2, Nat>, K.deps_of(K.Column{key, deps, own} <> rest, id), K.deps_of(rest, id), pick_deps_f(deps, K.deps_of(rest, id), Nat.is_eq(key, id), n)), deps_in(rest, all, id, cv_rest(deps, all, own, rest, v), S.has_split_tail(key, K.ids(rest), id, n, h))))
