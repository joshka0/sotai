import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/facts.bend as Facts
import ../kernel/subjects.bend as Subjects
import ../kernel/replay.bend as Replay
import ./support.bend as Support
import ./actor-scope.bend as Scope

law disabled_user:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +action: Types.Action
  for +r: Nat
  for disabled: {Subjects.active(Replay.snapshot(s), u) == False{} : Bool}
  {K.check(s, Types.Request{Types.User{u}, now, link}, action, r) == False{} : Bool}

law transitive_membership:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +g: Nat
  for +h: Nat
  for +u: Nat
  for edge: {Facts.has(Replay.snapshot(s), Types.Fact{Types.MemberGroup{}, g, h, 0n}) == True{} : Bool}
  for member: {Subjects.member(Replay.snapshot(s), h, u) == True{} : Bool}
  {Subjects.member(Replay.snapshot(s), g, u) == True{} : Bool}

law reject_group_cycle:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: Types.Actor
  for +g: Nat
  for +h: Nat
  for path: {Subjects.contains_group(Replay.snapshot(s), h, g) == True{} : Bool}
  {Support.succeeds(K.apply(s, actor, Types.AddMember{g, Types.Group{h}}, at)) == False{} : Bool}

law everyone_active_users:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for enabled: {Subjects.active(Replay.snapshot(s), u) == True{} : Bool}
  {Subjects.member(Replay.snapshot(s), 0n, u) == True{} : Bool}

law everyone_immutable:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: Types.Actor
  for +who: Types.Subject
  {Support.succeeds(K.apply(s, actor, Types.AddMember{0n, who}, at)) || Support.succeeds(K.apply(s, actor, Types.RemoveMember{0n, who}, at)) == False{} : Bool}

law sync_only:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +g: Nat
  for +who: Types.Subject
  for synced: {Facts.flag(Replay.snapshot(s), Types.SyncedGroup{}, g) == True{} : Bool}
  {Support.succeeds(K.apply(s, Types.Person{u}, Types.AddMember{g, who}, at)) || Support.succeeds(K.apply(s, Types.Person{u}, Types.RemoveMember{g, who}, at)) == False{} : Bool}

# Admin-only account/group/creator commands are denied to every non-admin person.
law local_group_authority:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +at: Nat
  for +cmd: Types.Command
  for not_admin: {Subjects.admin(Replay.snapshot(s), u) == False{} : Bool}
  {Support.implies(Scope.person_admin_only(cmd), Bool.not(Support.succeeds(K.apply(s, Types.Person{u}, cmd, at)))) == True{} : Bool}

law membership_authority:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +g: Nat
  for +who: Types.Subject
  for not_manager: {Facts.has(Replay.snapshot(s), Types.Fact{Types.GroupManager{}, g, u, 0n}) == False{} : Bool}
  {Support.succeeds(K.apply(s, Types.Person{u}, Types.AddMember{g, who}, at)) || Support.succeeds(K.apply(s, Types.Person{u}, Types.RemoveMember{g, who}, at)) == False{} : Bool}


# R3: disabled persons cannot append any command, including admin commands.
law disabled_person_commands_fail:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +cmd: Types.Command
  for disabled: {Subjects.active(Replay.snapshot(s), u) == False{} : Bool}
  {Support.succeeds(K.apply(s, Types.Person{u}, cmd, at)) == False{} : Bool}

# R46: groups are recipients only, even when they hold a manager grant.
law groups_never_request:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +g: Nat
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +action: Types.Action
  for +r: Nat
  {K.check(s, Types.Request{Types.Group{g}, now, link}, action, r) == False{} : Bool}
