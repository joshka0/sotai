import Base
import ../Kernel.bend as K
import ../LAWS.bend as Laws
import ./logic.bend as L
import ./nat.bend as N
import ./lists.bend as S
import ./lists2.bend as M

# The plan in forward order, without the reversed accumulator.
def plan_fwd(fuel: Nat, choice: Maybe<&2, K.Column>, +g: List<&2, K.Column>, +rs: List<&2, K.Reach>, +placed: List<&2, Nat>) -> List<&2, K.PlanColumn>:
  match fuel:
    case 0n:
      Nil{}
    case 1n+p:
      match choice:
        case None{}:
          Nil{}
        case Some{+c}:
          match c:
            case K.Column{+id, +deps, own}:
              K.fixed_column(rs, c) <> plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)

def sched_fwd(fuel: Nat, choice: Maybe<&2, K.Column>, +g: List<&2, K.Column>, +rs: List<&2, K.Reach>, +placed: List<&2, Nat>, +rev: List<&2, K.PlanColumn>) -> {K.schedule(fuel, choice, g, rs, placed, rev) == List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), plan_fwd(fuel, choice, g, rs, placed)) : List<&2, K.PlanColumn>}:
  match fuel choice:
    case 0n _:
      Equal.sym(List<&2, K.PlanColumn>, List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), Nil{}), List.reverse(&2, K.PlanColumn, rev), M.append_nil(K.PlanColumn, List.reverse(&2, K.PlanColumn, rev)))
    case 1n+(+p) None{}:
      Equal.sym(List<&2, K.PlanColumn>, List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), Nil{}), List.reverse(&2, K.PlanColumn, rev), M.append_nil(K.PlanColumn, List.reverse(&2, K.PlanColumn, rev)))
    case 1n+(+p) Some{K.Column{+id, +deps, +own}}:
      Equal.trans(List<&2, K.PlanColumn>, K.schedule(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed, K.fixed_column(rs, K.Column{id, deps, own}) <> rev), List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, K.fixed_column(rs, K.Column{id, deps, own}) <> rev), plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)), List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), K.fixed_column(rs, K.Column{id, deps, own}) <> plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)),
        sched_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed, K.fixed_column(rs, K.Column{id, deps, own}) <> rev),
        Equal.trans(List<&2, K.PlanColumn>, List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, K.fixed_column(rs, K.Column{id, deps, own}) <> rev), plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)), List.append(&2, K.PlanColumn, List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), [K.fixed_column(rs, K.Column{id, deps, own})]), plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)), List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), K.fixed_column(rs, K.Column{id, deps, own}) <> plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)),
          Equal.cong(List<&2, K.PlanColumn>, List<&2, K.PlanColumn>, w => List.append(&2, K.PlanColumn, w, plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed)), List.reverse(&2, K.PlanColumn, K.fixed_column(rs, K.Column{id, deps, own}) <> rev), List.append(&2, K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), [K.fixed_column(rs, K.Column{id, deps, own})]), M.rev_go(K.PlanColumn, rev, [K.fixed_column(rs, K.Column{id, deps, own})])),
          M.append_snoc(K.PlanColumn, List.reverse(&2, K.PlanColumn, rev), K.fixed_column(rs, K.Column{id, deps, own}), plan_fwd(p, K.first_ready(g, rs, id <> placed), g, rs, id <> placed))))
