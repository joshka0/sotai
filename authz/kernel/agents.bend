import Base
import ./types.bend as Types
import ./facts.bend as Facts
import ./tree.bend as Tree
import ./roles.bend as Roles
import ./anonymous.bend as Anonymous
import ./subjects.bend as S

def scope_match(+scan: List<&2, Types.Fact>, +xs: List<&2, Types.Fact>, +agent: Nat, +id: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case Types.Fact{r, o, s, v} <> t:
      (Nat.is_eq(Facts.relation_code(r), Facts.relation_code(Types.AgentScope{})) && Nat.is_eq(o, agent) && (Nat.is_eq(Tree.node_kind(xs, s), 2n) || Nat.is_eq(Tree.node_kind(xs, s), 3n)) && Tree.alive(xs, s) && Tree.beneath(xs, s, id)) || scope_match(t, xs, agent, id)

def live(+xs: List<&2, Types.Fact>, +a: Nat) -> Bool:
  Facts.exists(Facts.field(xs, Types.AgentOwner{}, a)) && Bool.not(Facts.flag(xs, Types.AgentRevoked{}, a))

# Rule 64 uses the effective editor ceiling after the universal editor cap.
def control_ceiling(+xs: List<&2, Types.Fact>, +a: Nat) -> Bool:
  Bool.not(Facts.flag(xs, Types.AgentBounded{}, a)) && Nat.is_ge(Facts.number(Facts.field(xs, Types.AgentMaximum{}, a)), Types.editor())

def own_grant(+fuel: Nat, +xs: List<&2, Types.Fact>, +a: Nat, +id: Nat) -> Nat:
  match fuel:
    case 0n: 0n
    case 1n+p:
      Nat.max(Facts.grant_value(xs, Types.Agent{a}, id), Bool.pick(Unit -> Nat,
        Nat.is_eq(id, 0n) || Facts.flag(xs, Types.Restricted{}, id), u => 0n, u => own_grant(p, xs, a, Tree.parent(xs, id)))(Unit{}))

def ceiling(+xs: List<&2, Types.Fact>, +a: Nat, +id: Nat) -> Nat:
  Bool.pick(Nat, Bool.not(Facts.flag(xs, Types.AgentBounded{}, a)) || scope_match(xs, xs, a, id), Facts.number(Facts.field(xs, Types.AgentMaximum{}, a)), 0n)

def allowance(+xs: List<&2, Types.Fact>, +a: Nat, +id: Nat) -> Nat:
  Nat.max(ceiling(xs, a, id), own_grant(1n+List.length(&2, Types.Fact, xs), xs, a, id))

def agent_private(+xs: List<&2, Types.Fact>, +a: Nat, +id: Nat) -> Nat:
  Bool.pick(Nat, live(xs, a), Nat.min(Roles.private_role(xs, Facts.number(Facts.field(xs, Types.AgentOwner{}, a)), id), Nat.min(allowance(xs, a, id), Types.editor())), 0n)

def normal_role(+xs: List<&2, Types.Fact>, +a: Nat, +now: Nat, +id: Nat) -> Nat:
  Nat.min(Anonymous.user_role(xs, Facts.number(Facts.field(xs, Types.AgentOwner{}, a)), now, None{}, id), Nat.min(allowance(xs, a, id), Types.editor()))

def agent_role(+xs: List<&2, Types.Fact>, +a: Nat, +now: Nat, +link: Maybe<&2, Nat>, +id: Nat) -> Nat:
  Bool.pick(Nat, live(xs, a) && S.active(xs, Facts.number(Facts.field(xs, Types.AgentOwner{}, a))),
    Nat.max(normal_role(xs, a, now, id), Anonymous.public_role(xs, now, link, id)), 0n)
