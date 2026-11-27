import Base
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/space-directory.bend as DIR
import ../laws/support.bend as S
import ./logic.bend as L
import ./lk-gen.bend as LG

# The filter the space directory applies to each candidate id.
def dc(+xs: List<&2, T.Fact>, +req: T.Request, +id: Nat) -> Bool:
  Tree.alive(xs, id) && Nat.is_eq(Tree.node_kind(xs, id), 2n) && V.visible(xs, req, id)

def idk(+r: Nat, M: List<&2, T.Fact>, +X: List<&2, T.SpaceInfo>, K: Bool) -> {DIR.ids(List.filter.put(T.SpaceInfo, T.SpaceInfo{r, M}, X, K)) == List.filter.put(Nat, r, DIR.ids(X), K) : List<&2, Nat>}:
  match K:
    case True{}:
      {==}
    case False{}:
      {==}

def ids_step(+xs: List<&2, T.Fact>, +req: T.Request, +id: Nat, +rest: List<&2, Nat>) -> {DIR.ids(DIR.scan(id <> rest, xs, req)) == List.filter.put(Nat, id, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id)) : List<&2, Nat>}:
  idk(id, Bool.pick(List<&2, T.Fact>, V.signed_in(xs, req), DIR.managers(xs, xs, id), Nil{}), DIR.scan(rest, xs, req), dc(xs, req, id))

def ds_nl(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +x: Nat, e: {V.listed(ids, x) == False{} : Bool}) -> {V.listed(DIR.ids(DIR.scan(ids, xs, req)), x) == False{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      +e2 = e
      %Equal.sym(List<&2, Nat>, DIR.ids(DIR.scan(id <> rest, xs, req)), List.filter.put(Nat, id, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id)), ids_step(xs, req, id, rest)) : {V.listed(_, x) == False{} : Bool}
      LG.g_nl(id, rest, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id), x, ds_nl(rest, xs, req, x, L.or_false_r(Nat.is_eq(id, x), V.listed(rest, x), e2)), e2)

def ds_un(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, u: {S.unique_ids(ids) == True{} : Bool}) -> {S.unique_ids(DIR.ids(DIR.scan(ids, xs, req))) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      +u2 = u
      %Equal.sym(List<&2, Nat>, DIR.ids(DIR.scan(id <> rest, xs, req)), List.filter.put(Nat, id, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id)), ids_step(xs, req, id, rest)) : {S.unique_ids(_) == True{} : Bool}
      LG.g_un(id, rest, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id), ds_un(rest, xs, req, L.and_r(Bool.not(V.listed(rest, id)), S.unique_ids(rest), u2)), y => ds_nl(rest, xs, req, id, y), u2)

def dk_link(+xs: List<&2, T.Fact>, +req: T.Request, +id: Nat, +x: Nat, e: {id == x : Nat}) -> {dc(xs, req, id) == dc(xs, req, x) : Bool}:
  %e : {dc(xs, req, id) == dc(xs, req, _) : Bool}
  {==}

# The directory lists exactly the candidates that pass its filter.
def ds_eq(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +x: Nat) -> {V.listed(DIR.ids(DIR.scan(ids, xs, req)), x) == V.listed(ids, x) && dc(xs, req, x) : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      %Equal.sym(List<&2, Nat>, DIR.ids(DIR.scan(id <> rest, xs, req)), List.filter.put(Nat, id, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id)), ids_step(xs, req, id, rest)) : {V.listed(_, x) == V.listed(id <> rest, x) && dc(xs, req, x) : Bool}
      LG.g_eq(id, x, rest, DIR.ids(DIR.scan(rest, xs, req)), dc(xs, req, id), dc(xs, req, x), Nat.is_eq(id, x), {==}, e => dk_link(xs, req, id, x, e), ds_eq(rest, xs, req, x))
