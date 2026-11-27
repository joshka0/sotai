import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/views.bend as V
import ./logic.bend as L

def user_role_off(-xs: List<&2, T.Fact>, -u: Nat, -now: Nat, -link: Maybe<&2, Nat>, -id: Nat, e: {Subjects.active(xs, u) == False{} : Bool}) -> {V.role(xs, T.Request{T.User{u}, now, link}, id) == 0n : Nat}:
  %Equal.sym(Bool, Subjects.active(xs, u), False{}, e) : {Nat.max(Bool.pick(Nat, _, Nat.max(Roles.private_role(xs, u, id), Anonymous.public_role(xs, now, link, id)), 0n), Bool.pick(Nat, (_ && F.flag(xs, T.Admin{}, u)) && Tree.alive(xs, id), T.viewer(), 0n)) == 0n : Nat}
  {==}

# A zero role permits no action.
def can_zero(+xs: List<&2, T.Fact>, -req: T.Request, action: T.Action, +id: Nat, e: {V.role(xs, req, id) == 0n : Nat}) -> {V.can(xs, req, action, id) == False{} : Bool}:
  match action:
    case T.Read{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 1n) == False{} : Bool}
      {==}
    case T.Comment{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 2n) == False{} : Bool}
      {==}
    case T.Create{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 3n) == False{} : Bool}
      {==}
    case T.Edit{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 3n) == False{} : Bool}
      {==}
    case T.MoveContent{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 3n) == False{} : Bool}
      {==}
    case T.Delete{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 3n) == False{} : Bool}
      {==}
    case T.Share{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(Tree.node_kind(xs, id), 3n) && Nat.is_ge(_, 3n) == False{} : Bool}
      L.and_false_r(Nat.is_ge(Tree.node_kind(xs, id), 3n), Nat.is_ge(0n, 3n), {==})
    case T.Manage{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_ge(_, 4n) == False{} : Bool}
      {==}
    case T.Audit{}:
      %Equal.sym(Nat, V.role(xs, req, id), 0n, e) : {Nat.is_eq(Tree.node_kind(xs, id), 2n) && Nat.is_eq(_, 4n) == False{} : Bool}
      L.and_false_r(Nat.is_eq(Tree.node_kind(xs, id), 2n), Nat.is_eq(0n, 4n), {==})
