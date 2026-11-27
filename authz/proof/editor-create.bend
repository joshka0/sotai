import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/tree.bend as Tree
import ../kernel/roles.bend as Roles
import ../kernel/anonymous.bend as Anonymous
import ../kernel/agents.bend as Agents
import ../kernel/replay.bend as Replay
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ../kernel/views.bend as V
import ../laws/support.bend as S
import ../laws/command-progress.bend as Progress
import ./logic.bend as L
import ./order.bend as Ord
import ./outcomes.bend as O
import ./decisions.bend as Dec

def ur_alive(A: Bool, AL: Bool, +M: Nat, B: Bool, e: {Nat.is_ge(Bool.pick(Nat, A, Nat.max(Bool.pick(Nat, A && AL, M, 0n), Bool.pick(Nat, B, 1n, 0n)), 0n), 3n) == True{} : Bool}) -> {AL == True{} : Bool}:
  match A AL B:
    case True{} True{} _:
      {==}
    case True{} False{} True{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case True{} False{} False{}:
      L.absurd_ft({False{} == True{} : Bool}, e)
    case False{} AL _:
      L.absurd_ft({AL == True{} : Bool}, e)

# An editor-level user role implies the target is alive.
def user_alive(+xs: List<&2, T.Fact>, +u: Nat, +p: Nat, e: {Nat.is_ge(Anonymous.user_role(xs, u, 0n, None{}, p), 3n) == True{} : Bool}) -> {Tree.alive(xs, p) == True{} : Bool}:
  ur_alive(Sub.active(xs, u), Tree.alive(xs, p), Nat.max(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, p), Bool.pick(Nat, Nat.is_gt(Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, p), 0n) && Nat.is_eq(Roles.inherited(1n+List.length(&2, T.Fact, xs), xs, u, Tree.space_of(1n+List.length(&2, T.Fact, xs), xs, p)), T.manager()), T.manager(), 0n)), Tree.alive(xs, p) && (Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, p) || Anonymous.link_access(xs, 0n, None{}, p)), e)

def ag3(L0: Bool, +UR: Nat, +M: Nat, B: Bool, e: {Nat.is_ge(Bool.pick(Nat, L0, Nat.max(Nat.min(UR, M), Bool.pick(Nat, B, 1n, 0n)), 0n), 3n) == True{} : Bool}) -> {Nat.is_ge(UR, 3n) == True{} : Bool}:
  match L0:
    case True{}:
      Ord.ge_min_l(UR, M, 3n, Ord.ge3_max_small(Nat.min(UR, M), B, e))
    case False{}:
      L.absurd_ft({Nat.is_ge(UR, 3n) == True{} : Bool}, e)

def agent_alive(+xs: List<&2, T.Fact>, +a: Nat, +p: Nat, e: {Nat.is_ge(Agents.agent_role(xs, a, 0n, None{}, p), 3n) == True{} : Bool}) -> {Tree.alive(xs, p) == True{} : Bool}:
  user_alive(xs, F.number(F.field(xs, T.AgentOwner{}, a)), p, ag3(Agents.live(xs, a) && Sub.active(xs, F.number(F.field(xs, T.AgentOwner{}, a))), Anonymous.user_role(xs, F.number(F.field(xs, T.AgentOwner{}, a)), 0n, None{}, p), Nat.min(Agents.allowance(xs, a, p), T.editor()), Tree.alive(xs, p) && (Anonymous.public_path(1n+List.length(&2, T.Fact, xs), xs, p) || Anonymous.link_access(xs, 0n, None{}, p)), e))

def tok_live(AA: Bool, m: Maybe<&2, Nat>, ea: {AA == True{} : Bool}, em: {F.exists(m) == True{} : Bool}) -> {F.exists(Bool.pick(Maybe<&2, Nat>, AA, m, None{})) == True{} : Bool}:
  match AA:
    case True{}:
      em
    case False{}:
      L.absurd_ft({False{} == True{} : Bool}, ea)

def Progress.editor_creates_children_and_links(s, valid, at, actor, p, expiry, request_actor, editor):
  match actor:
    case T.Person{+u}:
      +ed = editor
      +ra = request_actor
      O.and_true(S.implies(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Person{u}, T.CreateFolder{p}, at))) && S.implies(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Person{u}, T.CreatePage{p}, at))), S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), S.succeeds(K.apply(s, T.Person{u}, T.CreateLink{p, expiry}, at))), O.and_true(S.implies(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Person{u}, T.CreateFolder{p}, at))), S.implies(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Person{u}, T.CreatePage{p}, at))), L.impl_intro(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Person{u}, T.CreateFolder{p}, at)), h => O.succeeds_of(s, T.Person{u}, T.CreateFolder{p}, at, O.accepted(s, T.Person{u}, T.CreateFolder{p}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreateFolder{p}, at), T.Forbidden{}, ra, Dec.vt_req_permit(Tree.parent_valid(Replay.snapshot(s), p, False{}), Auth.can(Replay.snapshot(s), T.Person{u}, T.Create{}, p), h, ed))))), L.impl_intro(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Person{u}, T.CreatePage{p}, at)), h => O.succeeds_of(s, T.Person{u}, T.CreatePage{p}, at, O.accepted(s, T.Person{u}, T.CreatePage{p}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreatePage{p}, at), T.Forbidden{}, ra, Dec.vt_req_permit(Tree.parent_valid(Replay.snapshot(s), p, True{}), Auth.can(Replay.snapshot(s), T.Person{u}, T.Create{}, p), h, ed)))))), L.impl_intro(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), S.succeeds(K.apply(s, T.Person{u}, T.CreateLink{p, expiry}, at)), +h => O.succeeds_of(s, T.Person{u}, T.CreateLink{p, expiry}, at, O.accepted(s, T.Person{u}, T.CreateLink{p, expiry}, at, Dec.gate_permit(Sub.active(Replay.snapshot(s), u), C.person_decision(Replay.snapshot(s), u, T.CreateLink{p, expiry}, at), T.Forbidden{}, ra, Dec.vt_req_permit(Tree.alive(Replay.snapshot(s), p) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), Auth.can(Replay.snapshot(s), T.Person{u}, T.Share{}, p), O.and_true(Tree.alive(Replay.snapshot(s), p), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), user_alive(Replay.snapshot(s), u, p, Ord.ge3_max_small(Anonymous.user_role(Replay.snapshot(s), u, 0n, None{}, p), Sub.admin(Replay.snapshot(s), u) && Tree.alive(Replay.snapshot(s), p), ed)), h), O.and_true(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), Nat.is_ge(V.role(Replay.snapshot(s), Auth.request(T.Person{u}), p), T.editor()), h, ed)))))))
    case T.Token{+a}:
      +ed = editor
      +ra = request_actor
      O.and_true(S.implies(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Token{a}, T.CreateFolder{p}, at))) && S.implies(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Token{a}, T.CreatePage{p}, at))), S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), S.succeeds(K.apply(s, T.Token{a}, T.CreateLink{p, expiry}, at))), O.and_true(S.implies(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Token{a}, T.CreateFolder{p}, at))), S.implies(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Token{a}, T.CreatePage{p}, at))), L.impl_intro(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Token{a}, T.CreateFolder{p}, at)), h => O.succeeds_of(s, T.Token{a}, T.CreateFolder{p}, at, O.accepted(s, T.Token{a}, T.CreateFolder{p}, at, Dec.gate_permit(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateFolder{p}, at), T.Forbidden{}, tok_live(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)) && Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), F.field(Replay.snapshot(s), T.AgentOwner{}, a), ra, L.and_l(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)), L.and_l(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)), Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), ra))), Dec.vt_req_permit(Tree.parent_valid(Replay.snapshot(s), p, False{}), Auth.can(Replay.snapshot(s), T.Token{a}, T.Create{}, p), h, ed))))), L.impl_intro(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Token{a}, T.CreatePage{p}, at)), h => O.succeeds_of(s, T.Token{a}, T.CreatePage{p}, at, O.accepted(s, T.Token{a}, T.CreatePage{p}, at, Dec.gate_permit(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreatePage{p}, at), T.Forbidden{}, tok_live(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)) && Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), F.field(Replay.snapshot(s), T.AgentOwner{}, a), ra, L.and_l(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)), L.and_l(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)), Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), ra))), Dec.vt_req_permit(Tree.parent_valid(Replay.snapshot(s), p, True{}), Auth.can(Replay.snapshot(s), T.Token{a}, T.Create{}, p), h, ed)))))), L.impl_intro(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), S.succeeds(K.apply(s, T.Token{a}, T.CreateLink{p, expiry}, at)), +h => O.succeeds_of(s, T.Token{a}, T.CreateLink{p, expiry}, at, O.accepted(s, T.Token{a}, T.CreateLink{p, expiry}, at, Dec.gate_permit(F.exists(Sub.actor_owner(Replay.snapshot(s), T.Token{a})), C.token_decision(Replay.snapshot(s), a, T.CreateLink{p, expiry}, at), T.Forbidden{}, tok_live(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)) && Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), F.field(Replay.snapshot(s), T.AgentOwner{}, a), ra, L.and_l(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)), Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)), L.and_l(F.exists(F.field(Replay.snapshot(s), T.AgentOwner{}, a)) && Bool.not(F.flag(Replay.snapshot(s), T.AgentRevoked{}, a)), Sub.active(Replay.snapshot(s), F.number(F.field(Replay.snapshot(s), T.AgentOwner{}, a))), ra))), Dec.vt_req_permit(Tree.alive(Replay.snapshot(s), p) && Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), Auth.can(Replay.snapshot(s), T.Token{a}, T.Share{}, p), O.and_true(Tree.alive(Replay.snapshot(s), p), Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), agent_alive(Replay.snapshot(s), a, p, Ord.ge3_max_small(Agents.agent_role(Replay.snapshot(s), a, 0n, None{}, p), False{}, ed)), h), O.and_true(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), Nat.is_ge(V.role(Replay.snapshot(s), Auth.request(T.Token{a}), p), T.editor()), h, ed)))))))
    case T.Sync{}:
      L.absurd_ft({S.implies(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.Sync{}, T.CreateFolder{p}, at))) && S.implies(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.Sync{}, T.CreatePage{p}, at))) && S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), S.succeeds(K.apply(s, T.Sync{}, T.CreateLink{p, expiry}, at))) == True{} : Bool}, request_actor)
    case T.SignIn{}:
      L.absurd_ft({S.implies(Tree.parent_valid(Replay.snapshot(s), p, False{}), S.succeeds(K.apply(s, T.SignIn{}, T.CreateFolder{p}, at))) && S.implies(Tree.parent_valid(Replay.snapshot(s), p, True{}), S.succeeds(K.apply(s, T.SignIn{}, T.CreatePage{p}, at))) && S.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), p), 3n), S.succeeds(K.apply(s, T.SignIn{}, T.CreateLink{p, expiry}, at))) == True{} : Bool}, request_actor)
