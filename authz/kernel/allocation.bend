import Base
import ./types.bend as T
import ./facts.bend as F

# Resource and link ids share a monotone ledger. Commands cannot choose ids.
def next_id(+xs: List<&2, T.Fact>) -> Nat:
  match xs:
    case Nil{}: 1n
    case T.Fact{r, o, u, v} <> rest:
      Nat.max(Bool.pick(Nat, F.same_relation(r, T.UsedId{}), 1n+o, 1n), next_id(rest))

def reserve(+xs: List<&2, T.Fact>) -> List<&2, T.Fact>:
  F.put(xs, T.Fact{T.UsedId{}, next_id(xs), 0n, 0n})

# Agents have a separate server namespace; deletion retains revocation markers.
def next_agent(+xs: List<&2, T.Fact>) -> Nat:
  match xs:
    case Nil{}: 1n
    case T.Fact{r, o, u, v} <> rest:
      Nat.max(Bool.pick(Nat, F.same_relation(r, T.AgentOwner{}) || F.same_relation(r, T.AgentRevoked{}), 1n+o, 1n), next_agent(rest))
