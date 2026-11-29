import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/facts.bend as Facts
import ../kernel/subjects.bend as Subjects
import ../kernel/agents.bend as Agents
import ../kernel/replay.bend as Replay
import ../kernel/views.bend as Views
import ../kernel/anonymous.bend as Anonymous
import ../kernel/delegation.bend as D
import ./support.bend as Support
import ./intent-predicates.bend as P
import ./actor-scope.bend as Scope

# R32/106: the owner's rank here excludes the owner's rule 105 admin read.
law agent_never_above_user:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +r: Nat
  {Nat.is_le(Views.role(Replay.snapshot(s), Types.Request{Types.Agent{a}, now, link}, r), Support.user_rank(s, Facts.number(Facts.field(Replay.snapshot(s), Types.AgentOwner{}, a)), now, link, r)) == True{} : Bool}

law agent_never_above_allowance:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +r: Nat
  {Nat.is_le(Views.role(Replay.snapshot(s), Types.Request{Types.Agent{a}, now, link}, r), Nat.max(Agents.allowance(Replay.snapshot(s), a, r), Anonymous.public_role(Replay.snapshot(s), now, link, r))) == True{} : Bool}

law agent_never_above_editor:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Nat
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +r: Nat
  {Nat.is_le(Views.role(Replay.snapshot(s), Types.Request{Types.Agent{a}, now, link}, r), Types.editor()) == True{} : Bool}

law agent_cannot_change_policy:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +a: Nat
  for +r: Nat
  for +g: Types.Subject
  for +v: Nat
  {Support.succeeds(K.apply(s, Types.Token{a}, Types.Restrict{r}, at)) || Support.succeeds(K.apply(s, Types.Token{a}, Types.Unrestrict{r}, at)) || Support.succeeds(K.apply(s, Types.Token{a}, Types.Publish{r}, at)) || Support.succeeds(K.apply(s, Types.Token{a}, Types.Unpublish{r}, at)) == False{} : Bool}

law agent_cannot_administer:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +a: Nat
  for +u: Nat
  for +g: Nat
  for +who: Types.Subject
  for +cmd: Types.Command
  {Support.implies(Bool.not(Scope.token_allowed(cmd)), Bool.not(Support.succeeds(K.apply(s, Types.Token{a}, cmd, at)))) && Support.implies(Bool.not(P.unbounded_editor(Replay.snapshot(s), a)), Bool.not(Support.succeeds(K.apply(s, Types.Token{a}, Types.CreateSpace{}, at)) || Support.succeeds(K.apply(s, Types.Token{a}, Types.AddMember{g, who}, at)) || Support.succeeds(K.apply(s, Types.Token{a}, Types.RemoveMember{g, who}, at)))) && Support.implies(P.active_actor(Replay.snapshot(s), Types.Token{a}) && P.unbounded_editor(Replay.snapshot(s), a) && P.creates_space(Replay.snapshot(s), Facts.number(Facts.field(Replay.snapshot(s), Types.AgentOwner{}, a))), Support.succeeds(K.apply(s, Types.Token{a}, Types.CreateSpace{}, at))) && Support.implies(P.active_actor(Replay.snapshot(s), Types.Token{a}) && P.unbounded_editor(Replay.snapshot(s), a) && Facts.flag(Replay.snapshot(s), Types.LocalGroup{}, g) && Facts.has(Replay.snapshot(s), Types.Fact{Types.GroupManager{}, g, Facts.number(Facts.field(Replay.snapshot(s), Types.AgentOwner{}, a)), 0n}) && P.member_valid(Replay.snapshot(s), who) && Bool.not(P.member_cycle(Replay.snapshot(s), g, who)), Support.succeeds(K.apply(s, Types.Token{a}, Types.AddMember{g, who}, at)) && Support.succeeds(K.apply(s, Types.Token{a}, Types.RemoveMember{g, who}, at))) == True{} : Bool}
