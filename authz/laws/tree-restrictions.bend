import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/facts.bend as Facts
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as Replay
import ./support.bend as Support

# R11/51: new children need a live existing parent.
law tree_parent_existing:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: Types.Actor
  for +p: Nat
  for missing: {Tree.alive(Replay.snapshot(s), p) == False{} : Bool}
  {Support.succeeds(K.apply(s, actor, Types.CreateFolder{p}, at)) || Support.succeeds(K.apply(s, actor, Types.CreatePage{p}, at)) == False{} : Bool}

# R20: above-barrier grants cannot contribute without the exception.
law restriction_cuts_above:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +barrier: Nat
  for +r: Nat
  for restricted: {Facts.flag(Replay.snapshot(s), Types.Restricted{}, barrier) == True{} : Bool}
  for below: {Tree.beneath(Replay.snapshot(s), barrier, r) == True{} : Bool}
  for not_space_manager: {Nat.is_lt(Support.private(s, u, Tree.space_of(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), r)), Types.manager()) == True{} : Bool}
  {Nat.is_le(Support.private(s, u, r), Support.below_grants(Replay.snapshot(s), Replay.snapshot(s), u, barrier, r)) == True{} : Bool}

# R21: a space manager crosses every restriction in that space.
law space_manager_crosses_restriction:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +space: Nat
  for +r: Nat
  for space_kind: {Tree.node_kind(Replay.snapshot(s), space) == 2n : Nat}
  for manager: {Support.private(s, u, space) == Types.manager() : Nat}
  for below: {Tree.beneath(Replay.snapshot(s), space, r) == True{} : Bool}
  for alive: {Tree.alive(Replay.snapshot(s), r) == True{} : Bool}
  {K.check(s, Support.request(u), Types.Manage{}, r) == True{} : Bool}

# R22: restricting adds manager for the restricting user.
law restrictor_keeps_manager:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for accepted: {Support.succeeds(K.apply(s, Types.Person{u}, Types.Restrict{r}, at)) == True{} : Bool}
  {K.check(Types.Event{s, Types.Person{u}, Types.Restrict{r}, at}, Support.request(u), Types.Manage{}, r) == True{} : Bool}
