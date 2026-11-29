import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Sub
import ../kernel/replay.bend as R
import ../kernel/commands.bend as C
import ../kernel/delegation.bend as D
import ../kernel/lifecycle.bend as Life
import ../kernel/agents.bend as Agents
import ../kernel/reachability.bend as RC
import ./logic.bend as L
import ./outcomes.bend as Ox
import ./inv-groups-step.bend as GS
import ./editor-create.bend as EC
import ./ul-dec.bend as UD

def rr(b: Bool, -r1: T.Reason, -r2: T.Reason, -G: Type, e: {Bool.pick(T.Decision, b, T.Reject{r1}, T.Reject{r2}) == T.Permit{} : T.Decision}) -> G:
  match b:
    case True{}:
      Ox.rp_absurd(G, r1, e)
    case False{}:
      Ox.rp_absurd(G, r2, e)

# Only an active person creates an agent, so it gets an owner.
def ca_owner(actor: T.Actor, +xs: List<&2, T.Fact>, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, T.CreateAgent{mx, sc}, at)) == True{} : Bool}) -> {F.exists(R.actor_user(xs, actor)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      EC.tok_live(Sub.active(xs, u), Some{u}, UD.gate_b(Sub.active(xs, u), C.person_decision(xs, u, T.CreateAgent{mx, sc}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Person{u}, T.CreateAgent{mx, sc}, at), perm)), {==})
    case T.Token{+a}:
      rr(F.exists(Sub.actor_owner(xs, T.Token{a})), T.Forbidden{}, T.Forbidden{}, {F.exists(R.actor_user(xs, T.Token{a})) == True{} : Bool}, GS.perm_eq(C.decision(xs, T.Token{a}, T.CreateAgent{mx, sc}, at), perm))
    case T.Sync{}:
      Ox.rp_absurd({F.exists(R.actor_user(xs, T.Sync{})) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Sync{}, T.CreateAgent{mx, sc}, at), perm))
    case T.SignIn{}:
      Ox.rp_absurd({F.exists(R.actor_user(xs, T.SignIn{})) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.SignIn{}, T.CreateAgent{mx, sc}, at), perm))

# Only an agent's owner or an admin edits it, so it has an owner.
def ed_known(actor: T.Actor, +xs: List<&2, T.Fact>, +a: Nat, +mx: Nat, +sc: Maybe<&2, List<&2, Nat>>, +at: Nat, perm: {RC.permitted(C.decision(xs, actor, T.EditAgent{a, mx, sc}, at)) == True{} : Bool}) -> {F.exists(F.field(xs, T.AgentOwner{}, a)) == True{} : Bool}:
  match actor:
    case T.Person{+u}:
      L.and_l(F.exists(F.field(xs, T.AgentOwner{}, a)), Sub.admin(xs, u) || Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, a)), u), UD.gate_b(D.agent_known_to(xs, u, a), D.valid_then(Agents.live(xs, a) && D.ceiling_valid(xs, mx, sc) && D.ceiling_visible(xs, u, sc), D.require(Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, a)), u))), T.NotFoundReason{}, Ox.gate_inv(Sub.active(xs, u), C.person_decision(xs, u, T.EditAgent{a, mx, sc}, at), T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Person{u}, T.EditAgent{a, mx, sc}, at), perm))))
    case T.Token{+b}:
      rr(F.exists(Sub.actor_owner(xs, T.Token{b})), T.Forbidden{}, T.Forbidden{}, {F.exists(F.field(xs, T.AgentOwner{}, a)) == True{} : Bool}, GS.perm_eq(C.decision(xs, T.Token{b}, T.EditAgent{a, mx, sc}, at), perm))
    case T.Sync{}:
      Ox.rp_absurd({F.exists(F.field(xs, T.AgentOwner{}, a)) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.Sync{}, T.EditAgent{a, mx, sc}, at), perm))
    case T.SignIn{}:
      Ox.rp_absurd({F.exists(F.field(xs, T.AgentOwner{}, a)) == True{} : Bool}, T.Forbidden{}, GS.perm_eq(C.decision(xs, T.SignIn{}, T.EditAgent{a, mx, sc}, at), perm))
