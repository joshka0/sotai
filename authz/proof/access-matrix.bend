import Base
import ../kernel/types.bend as T
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/anonymous.bend as Anon
import ../kernel/agents.bend as Agents
import ../kernel/views.bend as V
import ../kernel/replay.bend as R
import ../laws/access-matrix.bend as Matrix
import ./nat.bend as N

# A read is marked only when the admin floor supplies its rank.
def read_pos(p: Nat, admin: Bool, alive: Bool) -> {Bool.pick(T.ReadAnswer, Nat.is_ge(1n+p, 1n), T.Found{}, Bool.pick(T.ReadAnswer, admin && alive, T.FoundByAdminRead{}, T.NotFound{})) == Bool.pick(T.ReadAnswer, Nat.is_ge(Nat.max(1n+p, Bool.pick(Nat, admin && alive, 1n, 0n)), 1n), Bool.pick(T.ReadAnswer, admin && Nat.is_eq(1n+p, 0n), T.FoundByAdminRead{}, T.Found{}), T.NotFound{}) : T.ReadAnswer}:
  match p admin alive:
    case 0n True{} True{}: {==}
    case 0n True{} False{}: {==}
    case 0n False{} True{}: {==}
    case 0n False{} False{}: {==}
    case 1n+q True{} True{}: {==}
    case 1n+q True{} False{}: {==}
    case 1n+q False{} True{}: {==}
    case 1n+q False{} False{}: {==}

def read_eq(rank: Nat, admin: Bool, alive: Bool) -> {Bool.pick(T.ReadAnswer, Nat.is_ge(rank, 1n), T.Found{}, Bool.pick(T.ReadAnswer, admin && alive, T.FoundByAdminRead{}, T.NotFound{})) == Bool.pick(T.ReadAnswer, Nat.is_ge(Nat.max(rank, Bool.pick(Nat, admin && alive, 1n, 0n)), 1n), Bool.pick(T.ReadAnswer, admin && Nat.is_eq(rank, 0n), T.FoundByAdminRead{}, T.Found{}), T.NotFound{}) : T.ReadAnswer}:
  match rank:
    case 0n:
      match admin alive:
        case True{} True{}: {==}
        case True{} False{}: {==}
        case False{} True{}: {==}
        case False{} False{}: {==}
    case 1n+p:
      read_pos(p, admin, alive)

def Matrix.admin_only_reads_are_marked(s, valid, q, r):
  match q:
    case T.Request{T.User{+u}, +now, +link}:
      read_eq(Anon.user_role(R.snapshot(s), u, now, link, r), Sub.admin(R.snapshot(s), u), Tree.alive(R.snapshot(s), r))
    case T.Request{T.Agent{+a}, +now, +link}:
      read_eq(Agents.agent_role(R.snapshot(s), a, now, link, r), False{}, False{})
    case T.Request{T.Anonymous{}, +now, +link}:
      read_eq(Anon.public_role(R.snapshot(s), now, link, r), False{}, False{})
    case T.Request{T.Group{+g}, +now, +link}:
      {==}
