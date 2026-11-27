import Base
import ../kernel/types.bend as T
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ./logic.bend as L
import ./lk-gen.bend as LG

# The filter a lookup applies to each candidate id.
def lc(+xs: List<&2, T.Fact>, +req: T.Request, +action: T.Action, +kind: T.ResourceType, +within: Maybe<&2, Nat>, +id: Nat) -> Bool:
  V.within_scope(xs, within, id) && Nat.is_eq(Tree.node_kind(xs, id), V.type_code(kind)) && V.can(xs, req, action, id)

def ls_nl(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +action: T.Action, +kind: T.ResourceType, +within: Maybe<&2, Nat>, +x: Nat, e: {V.listed(ids, x) == False{} : Bool}) -> {V.listed(V.lookup_scan(ids, xs, req, action, kind, within), x) == False{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      +e2 = e
      LG.g_nl(id, rest, V.lookup_scan(rest, xs, req, action, kind, within), lc(xs, req, action, kind, within, id), x, ls_nl(rest, xs, req, action, kind, within, x, L.or_false_r(Nat.is_eq(id, x), V.listed(rest, x), e2)), e2)

def ls_un(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +action: T.Action, +kind: T.ResourceType, +within: Maybe<&2, Nat>, u: {S.unique_ids(ids) == True{} : Bool}) -> {S.unique_ids(V.lookup_scan(ids, xs, req, action, kind, within)) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      +u2 = u
      LG.g_un(id, rest, V.lookup_scan(rest, xs, req, action, kind, within), lc(xs, req, action, kind, within, id), ls_un(rest, xs, req, action, kind, within, L.and_r(Bool.not(V.listed(rest, id)), S.unique_ids(rest), u2)), y => ls_nl(rest, xs, req, action, kind, within, id, y), u2)

def lk_link(+xs: List<&2, T.Fact>, +req: T.Request, +action: T.Action, +kind: T.ResourceType, +within: Maybe<&2, Nat>, +id: Nat, +x: Nat, e: {id == x : Nat}) -> {lc(xs, req, action, kind, within, id) == lc(xs, req, action, kind, within, x) : Bool}:
  %e : {lc(xs, req, action, kind, within, id) == lc(xs, req, action, kind, within, _) : Bool}
  {==}

# A lookup lists exactly the candidates that pass its filter.
def ls_eq(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +req: T.Request, +action: T.Action, +kind: T.ResourceType, +within: Maybe<&2, Nat>, +x: Nat) -> {V.listed(V.lookup_scan(ids, xs, req, action, kind, within), x) == V.listed(ids, x) && lc(xs, req, action, kind, within, x) : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +id <> +rest:
      LG.g_eq(id, x, rest, V.lookup_scan(rest, xs, req, action, kind, within), lc(xs, req, action, kind, within, id), lc(xs, req, action, kind, within, x), Nat.is_eq(id, x), {==}, e => lk_link(xs, req, action, kind, within, id, x, e), ls_eq(rest, xs, req, action, kind, within, x))
