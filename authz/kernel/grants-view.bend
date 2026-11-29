import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./views.bend as V
import ./replay.bend as R

# This view exposes grant tuples, never content, under rule 59.
def grants(+xs: List<&2, T.Fact>, +r: Nat) -> List<&2, T.Fact>:
  match xs:
    case Nil{}: Nil{}
    case h <> rest:
      T.Fact{rel, o, u, v} = h
      List.filter.put(T.Fact, h, grants(rest, r), Nat.is_eq(o, r) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.GrantGroup{}) || F.same_relation(rel, T.GrantAgent{})))

def may_list(+xs: List<&2, T.Fact>, +req: T.Request, +r: Nat) -> Bool:
  match req:
    case T.Request{T.User{u}, now, link}: S.admin(xs, u) || V.can(xs, req, T.Manage{}, r)
    case other: False{}

def list_grants(+state: T.State, +req: T.Request, +r: Nat) -> T.GrantAnswer:
  Bool.pick(T.GrantAnswer, Tree.alive(R.snapshot(state), r) && V.visible(R.snapshot(state), req, r) && may_list(R.snapshot(state), req, r), T.GrantResults{grants(R.snapshot(state), r)}, T.GrantsNotFound{})
