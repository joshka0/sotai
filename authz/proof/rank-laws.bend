import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ../laws/roles-grants.bend as RolesGrants
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as O
import ./facts-lib.bend as FL
import ./inv-rank.bend as IR
import ./inv-rank-step.bend as RS
import ./inv-rank-use.bend as RU

def ge4_of_eq(+rb: Nat, e: {Nat.is_eq(rb, 4n) == True{} : Bool}) -> {Nat.is_ge(rb, 4n) == True{} : Bool}:
  %Equal.sym(Nat, rb, 4n, N.eq_of_is_eq(rb, 4n, e)) : {Nat.is_ge(_, 4n) == True{} : Bool}
  {==}

def at4(+ra: Nat, +rb: Nat, o: {Nat.is_ge(ra, rb) == True{} : Bool}, e4: {Nat.is_eq(rb, 4n) == True{} : Bool}, le: {Nat.is_le(ra, 4n) == True{} : Bool}) -> {Nat.is_eq(ra, 4n) == True{} : Bool}:
  RU.ge4_eq(ra, N.ge_trans(ra, rb, 4n, o, ge4_of_eq(rb, e4)), le)


def RolesGrants.ordered_roles(s, valid, a, b, r, action, order, allowed):
  match action:
    case T.Read{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 1n, order, allowed)
    case T.Comment{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 2n, order, allowed)
    case T.Create{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 3n, order, allowed)
    case T.Edit{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 3n, order, allowed)
    case T.MoveContent{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 3n, order, allowed)
    case T.Delete{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 3n, order, allowed)
    case T.Manage{}:
      N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 4n, order, allowed)
    case T.Share{}:
      +al = allowed
      O.and_true(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(V.role(Replay.snapshot(s), a, r), 3n), L.and_l(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(V.role(Replay.snapshot(s), b, r), 3n), al), N.ge_trans(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), 3n, order, L.and_r(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), Nat.is_ge(V.role(Replay.snapshot(s), b, r), 3n), al)))
    case T.Audit{}:
      +al = allowed
      O.and_true(Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), Nat.is_eq(V.role(Replay.snapshot(s), a, r), 4n), L.and_l(Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), Nat.is_eq(V.role(Replay.snapshot(s), b, r), 4n), al), at4(V.role(Replay.snapshot(s), a, r), V.role(Replay.snapshot(s), b, r), order, L.and_r(Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n), Nat.is_eq(V.role(Replay.snapshot(s), b, r), 4n), al), RU.role_le(Replay.snapshot(s), a, r, RS.reach(s, valid))))
