import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/agents.bend as Agents
import ../kernel/views.bend as V
import ../kernel/delegation.bend as D
import ./logic.bend as L
import ./nat.bend as N
import ./order.bend as Ord
import ./facts-lib.bend as FL
import ./proj.bend as P
import ./inv-rank.bend as IR
import ./inv-rank-ops.bend as ROps

def in_code(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, +k: Nat, ek: {Nat.is_eq(F.relation_code(r), k) == True{} : Bool}, ein: {Sub.nat_member(IR.rcodes(), k) == True{} : Bool}) -> {P.in_fact(IR.rcodes(), T.Fact{r, o, s, v}) == True{} : Bool}:
  %Equal.sym(Nat, F.relation_code(r), k, N.eq_of_is_eq(F.relation_code(r), k, ek)) : {Sub.nat_member(IR.rcodes(), _) == True{} : Bool}
  ein

def cond_in(+r: T.Relation, +o: Nat, +s: Nat, +v: Nat, -id: Nat, +u: Nat, +xs: List<&2, T.Fact>, h: {(Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u)) == True{} : Bool}) -> {P.in_fact(IR.rcodes(), T.Fact{r, o, s, v}) == True{} : Bool}:
  FL.or_elim(Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u), Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u), {P.in_fact(IR.rcodes(), T.Fact{r, o, s, v}) == True{} : Bool}, h, h1 => in_code(r, o, s, v, 14n, L.and_l(Nat.is_eq(F.relation_code(r), 14n), Nat.is_eq(s, u), h1), {==}), h2 => in_code(r, o, s, v, 15n, L.and_l(Nat.is_eq(F.relation_code(r), 15n), Sub.member(xs, s, u), h2), {==}))

def pk_le(c: Bool, +v: Nat, ec: {c == True{} : Bool} -> {Nat.is_le(v, 4n) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Nat, c, v, 0n), 4n) == True{} : Bool}:
  match c:
    case True{}:
      ec({==})
    case False{}:
      {==}

# Under the grant invariant a direct role is at most manager.
def direct_le(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, e: {IR.allr(P.proj(IR.rcodes(), scan)) == True{} : Bool}) -> {Nat.is_le(Roles.direct(scan, xs, u, id), 4n) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+r, +o, +s, +v} <> +t:
      +e2 = e
      Ord.max_le(Bool.pick(Nat, Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantUser{})) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantGroup{})) && Sub.member(xs, s, u))), v, 0n), Roles.direct(t, xs, u, id), 4n, pk_le(Nat.is_eq(o, id) && ((Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantUser{})) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), F.relation_code(T.GrantGroup{})) && Sub.member(xs, s, u))), v, hc => ROps.head_r(T.Fact{r, o, s, v}, t, cond_in(r, o, s, v, id, u, xs, L.and_r(Nat.is_eq(o, id), (Nat.is_eq(F.relation_code(r), 14n) && Nat.is_eq(s, u)) || (Nat.is_eq(F.relation_code(r), 15n) && Sub.member(xs, s, u)), hc)), e2)), direct_le(t, xs, u, id, ROps.tail_r(T.Fact{r, o, s, v}, t, e2)))

def piu(C: Bool, -IR0: Nat, e: {Nat.is_le(IR0, 4n) == True{} : Bool}) -> {Nat.is_le(Bool.pick(Unit -> Nat, C, x => 0n, x => IR0)(Unit{}), 4n) == True{} : Bool}:
  match C:
    case True{}:
      {==}
    case False{}:
      e

def inh_le(fuel: Nat, +xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {Nat.is_le(Roles.inherited(fuel, xs, u, id), 4n) == True{} : Bool}:
  match fuel:
    case 0n:
      {==}
    case 1n+(+p):
      Ord.max_le(Roles.direct(xs, xs, u, id), Bool.pick(Unit -> Nat, Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), x => 0n, x => Roles.inherited(p, xs, u, Tree.parent(xs, id)))(Unit{}), 4n, direct_le(xs, xs, u, id, e), piu(Nat.is_eq(id, 0n) || F.flag(xs, T.Restricted{}, id), Roles.inherited(p, xs, u, Tree.parent(xs, id)), inh_le(p, xs, u, Tree.parent(xs, id), e)))

def priv_le(+xs: List<&2, T.Fact>, +u: Nat, +id: Nat, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {Nat.is_le(Roles.private_role(xs, u, id), 4n) == True{} : Bool}:
  Ord.pick_le(Sub.active(xs, u) && Tree.alive(xs, id), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id)), T.manager()), T.manager(), 0n)), 4n, Ord.max_le(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, id), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id)), T.manager()), T.manager(), 0n), 4n, inh_le(1n+List.length(&2, T.Fact, xs), xs, u, id, e), Ord.pick_le(Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, id)), T.manager()), 4n, 4n, {==})))

def user_le(+xs: List<&2, T.Fact>, +u: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {Nat.is_le(Anonymous.user_role(xs, u, now, link, id), 4n) == True{} : Bool}:
  Ord.pick_le(Sub.active(xs, u), Nat.max(Roles.private_role(xs, u, id), Anonymous.public_role(xs, now, link, id)), 4n, Ord.max_le(Roles.private_role(xs, u, id), Anonymous.public_role(xs, now, link, id), 4n, priv_le(xs, u, id, e), Ord.pick_le(Tree.alive(xs, id) && (Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, id) || Anonymous.link_access(xs, now, link, id)), 1n, 4n, {==})))

# Under the grant invariant every role is at most manager.
def role_le(+xs: List<&2, T.Fact>, q: T.Request, +id: Nat, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}) -> {Nat.is_le(V.role(xs, q, id), 4n) == True{} : Bool}:
  match q:
    case T.Request{who, +now, +link}:
      match who:
        case T.User{+u}:
          Ord.max_le(Anonymous.user_role(xs, u, now, link, id), Bool.pick(Nat, Sub.admin(xs, u) && Tree.alive(xs, id), 1n, 0n), 4n, user_le(xs, u, now, link, id, e), Ord.pick_le(Sub.admin(xs, u) && Tree.alive(xs, id), 1n, 4n, {==}))
        case T.Agent{+a}:
          Ord.max_le(Agents.agent_role(xs, a, now, link, id), 0n, 4n, Ord.pick_le(Agents.live(xs, a) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), Nat.max(Agents.normal_role(xs, a, now, id), Anonymous.public_role(xs, now, link, id)), 4n, Ord.max_le(Agents.normal_role(xs, a, now, id), Anonymous.public_role(xs, now, link, id), 4n, Ord.le_trans(Agents.normal_role(xs, a, now, id), Anonymous.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, a)), now, None{}, id), 4n, Ord.min_le_l(Anonymous.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, a)), now, None{}, id), Nat.min(Agents.allowance(xs, a, id), T.editor())), user_le(xs, F.number(F.field(xs, T.AgentOwner{}, a)), now, None{}, id, e)), Ord.pick_le(Tree.alive(xs, id) && (Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, id) || Anonymous.link_access(xs, now, link, id)), 1n, 4n, {==}))), {==})
        case T.Anonymous{}:
          Ord.max_le(Anonymous.public_role(xs, now, link, id), 0n, 4n, Ord.pick_le(Tree.alive(xs, id) && (Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, id) || Anonymous.link_access(xs, now, link, id)), 1n, 4n, {==}), {==})
        case T.Group{g}:
          {==}

def ge4_eq(p: Nat, e1: {Nat.is_ge(p, 4n) == True{} : Bool}, e2: {Nat.is_le(p, 4n) == True{} : Bool}) -> {Nat.is_eq(p, 4n) == True{} : Bool}:
  match p:
    case 0n:
      L.absurd_ft({False{} == True{} : Bool}, e1)
    case 1n+a:
      match a:
        case 0n:
          L.absurd_ft({False{} == True{} : Bool}, e1)
        case 1n+b:
          match b:
            case 0n:
              L.absurd_ft({False{} == True{} : Bool}, e1)
            case 1n+c:
              match c:
                case 0n:
                  L.absurd_ft({False{} == True{} : Bool}, e1)
                case 1n+d:
                  match d:
                    case 0n:
                      {==}
                    case 1n+f:
                      L.absurd_ft({Nat.is_eq(5n+f, 4n) == True{} : Bool}, e2)

def ge4_m0(p: Nat, e: {Nat.is_ge(Nat.max(p, 0n), 4n) == True{} : Bool}) -> {Nat.is_ge(p, 4n) == True{} : Bool}:
  match p:
    case 0n:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case 1n+q:
      e

def ge4_m0s(q: Nat, e: {Nat.is_ge(1n+Nat.max(q, 0n), 4n) == True{} : Bool}) -> {Nat.is_ge(1n+q, 4n) == True{} : Bool}:
  match q:
    case 0n:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case 1n+w:
      e

def ge4_m1(p: Nat, e: {Nat.is_ge(Nat.max(p, 1n), 4n) == True{} : Bool}) -> {Nat.is_ge(p, 4n) == True{} : Bool}:
  match p:
    case 0n:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case 1n+q:
      ge4_m0s(q, e)

def ge4_max(p: Nat, b: Bool, e: {Nat.is_ge(Nat.max(p, Bool.pick(Nat, b, 1n, 0n)), 4n) == True{} : Bool}) -> {Nat.is_ge(p, 4n) == True{} : Bool}:
  match b:
    case True{}:
      ge4_m1(p, e)
    case False{}:
      ge4_m0(p, e)

def mg_shape(A: Bool, +P0: Nat, b: Bool, ep: {Nat.is_le(P0, 4n) == True{} : Bool}, e: {Nat.is_ge(Bool.pick(Nat, A, Nat.max(P0, Bool.pick(Nat, b, 1n, 0n)), 0n), 4n) == True{} : Bool}) -> {Nat.is_eq(P0, 4n) == True{} : Bool}:
  match A:
    case True{}:
      ge4_eq(P0, ge4_max(P0, b, e), ep)
    case False{}:
      L.absurd_ft({Nat.is_eq(P0, 4n) == True{} : Bool}, e)

# Under the grant invariant a Manage check means manager of the resource.
def manages_of(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +e: {IR.allr(P.proj(IR.rcodes(), xs)) == True{} : Bool}, c: {V.can(xs, T.Request{T.User{u}, 0n, None{}}, T.Manage{}, r) == True{} : Bool}) -> {D.manages(xs, u, r) == True{} : Bool}:
  mg_shape(Sub.active(xs, u), Roles.private_role(xs, u, r), Tree.alive(xs, r) && (Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, r) || Anonymous.link_access(xs, 0n, None{}, r)), priv_le(xs, u, r, e), ge4_max(Anonymous.user_role(xs, u, 0n, None{}, r), Sub.admin(xs, u) && Tree.alive(xs, r), c))
