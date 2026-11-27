import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/agents.bend as Agents
import ../kernel/views.bend as V
import ./logic.bend as L

def pub_dead(AL: Bool, -B: Bool, e: {AL == False{} : Bool}) -> {Bool.pick(Nat, AL && B, 1n, 0n) == 0n : Nat}:
  match AL:
    case True{}:
      L.absurd({Bool.pick(Nat, True{} && B, 1n, 0n) == 0n : Nat}, e)
    case False{}:
      {==}

def ur_dead(A: Bool, AL: Bool, -M: Nat, -B: Bool, e: {AL == False{} : Bool}) -> {Bool.pick(Nat, A, Nat.max(Bool.pick(Nat, A && AL, M, 0n), Bool.pick(Nat, AL && B, 1n, 0n)), 0n) == 0n : Nat}:
  match A AL:
    case _ True{}:
      L.absurd({0n == 0n : Nat} -> {Bool.pick(Nat, A, Nat.max(Bool.pick(Nat, A && True{}, M, 0n), Bool.pick(Nat, True{} && B, 1n, 0n)), 0n) == 0n : Nat}, e)({==})
    case True{} False{}:
      {==}
    case False{} False{}:
      {==}

def user_dead(+xs: List<&2, T.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +r: Nat, +e: {Tree.alive(xs, r) == False{} : Bool}) -> {Anonymous.user_role(xs, u, now, link, r) == 0n : Nat}:
  ur_dead(Sub.active(xs, u), Tree.alive(xs, r), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, r), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, r)), T.manager()), T.manager(), 0n)), Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anonymous.link_access(xs, now, link, r), e)

def ag_dead(L0: Bool, -UR: Nat, -M: Nat, -P: Nat, e1: {UR == 0n : Nat}, e2: {P == 0n : Nat}) -> {Bool.pick(Nat, L0, Nat.max(Nat.min(UR, M), P), 0n) == 0n : Nat}:
  match L0:
    case True{}:
      %Equal.sym(Nat, UR, 0n, e1) : {Nat.max(Nat.min(_, M), P) == 0n : Nat}
      %Equal.sym(Nat, P, 0n, e2) : {Nat.max(0n, _) == 0n : Nat}
      {==}
    case False{}:
      {==}

def max_zero(-a: Nat, -b: Nat, ea: {a == 0n : Nat}, eb: {b == 0n : Nat}) -> {Nat.max(a, b) == 0n : Nat}:
  %Equal.sym(Nat, a, 0n, ea) : {Nat.max(_, b) == 0n : Nat}
  %Equal.sym(Nat, b, 0n, eb) : {Nat.max(0n, _) == 0n : Nat}
  {==}

def floor_off(ad: Bool) -> {Bool.pick(Nat, ad && False{}, 1n, 0n) == 0n : Nat}:
  match ad:
    case True{}: {==}
    case False{}: {==}

def floor_dead(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, e: {Tree.alive(xs, r) == False{} : Bool}) -> {Bool.pick(Nat, Sub.admin(xs, u) && Tree.alive(xs, r), 1n, 0n) == 0n : Nat}:
  %Equal.sym(Bool, Tree.alive(xs, r), False{}, e) : {Bool.pick(Nat, Sub.admin(xs, u) && _, 1n, 0n) == 0n : Nat}
  floor_off(Sub.admin(xs, u))

# A dead node gives every requester role zero.
def role_dead(+xs: List<&2, T.Fact>, q: T.Request, +r: Nat, +e: {Tree.alive(xs, r) == False{} : Bool}) -> {V.role(xs, q, r) == 0n : Nat}:
  match q:
    case T.Request{who, +now, +link}:
      match who:
        case T.User{+u}:
          max_zero(Anonymous.user_role(xs, u, now, link, r), Bool.pick(Nat, Sub.admin(xs, u) && Tree.alive(xs, r), 1n, 0n), user_dead(xs, u, now, link, r, e), floor_dead(xs, u, r, e))
        case T.Agent{+a}:
          max_zero(Agents.agent_role(xs, a, now, link, r), 0n, ag_dead(Agents.live(xs, a) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), Anonymous.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, a)), now, None{}, r), Nat.min(Agents.allowance(xs, a, r), T.editor()), Anonymous.public_role(xs, now, link, r), user_dead(xs, F.number(F.field(xs, T.AgentOwner{}, a)), now, None{}, r, e), pub_dead(Tree.alive(xs, r), Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anonymous.link_access(xs, now, link, r), e)), {==})
        case T.Anonymous{}:
          max_zero(Anonymous.public_role(xs, now, link, r), 0n, pub_dead(Tree.alive(xs, r), Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anonymous.link_access(xs, now, link, r), e), {==})
        case T.Group{g}:
          {==}
