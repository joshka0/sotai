import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/facts.bend as Facts
import ../kernel/tree.bend as Tree
import ../kernel/subjects.bend as Subjects
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../kernel/views.bend as Views
import ./support.bend as Support
import ./intent-predicates.bend as P

# R10: anonymous reads need publication or a presented link.
law anonymous_sources_only:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +r: Nat
  for unpublished: {Anonymous.public_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) == False{} : Bool}
  {K.check(s, Support.anon(), Types.Read{}, r) == False{} : Bool}

# R35: publication reaches the live uncut subtree.
law publication_reads_subtree:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +who: Types.Subject
  for enabled_subject: {P.enabled_subject(Replay.snapshot(s), who) == True{} : Bool}
  for +top: Nat
  for +r: Nat
  for published: {Facts.flag(Replay.snapshot(s), Types.Published{}, top) == True{} : Bool}
  for path: {Anonymous.link_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), top, r) == True{} : Bool}
  for alive: {Tree.alive(Replay.snapshot(s), r) == True{} : Bool}
  {K.check(s, Types.Request{who, 0n, None{}}, Types.Read{}, r) == True{} : Bool}

law share_link_reads_subtree:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +l: Nat
  for +now: Nat
  for +top: Nat
  for +r: Nat
  for target: {Facts.field(Replay.snapshot(s), Types.LinkTarget{}, l) == Some{top} : Maybe<&2, Nat>}
  for creator: {Nat.is_ge(Anonymous.link_creator_role(Replay.snapshot(s), l, top), Types.editor()) == True{} : Bool}
  for not_revoked: {Facts.flag(Replay.snapshot(s), Types.LinkRevoked{}, l) == False{} : Bool}
  for not_expired: {Anonymous.unexpired(Facts.field(Replay.snapshot(s), Types.LinkExpiry{}, l), now) == True{} : Bool}
  for uncut: {Anonymous.link_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), top, r) == True{} : Bool}
  for alive: {Tree.alive(Replay.snapshot(s), r) == True{} : Bool}
  {K.check(s, Types.Request{Types.Anonymous{}, now, Some{l}}, Types.Read{}, r) == True{} : Bool}

law expired_link_grants_nothing:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +l: Nat
  for +deadline: Nat
  for +now: Nat
  for +r: Nat
  for expiry: {Facts.field(Replay.snapshot(s), Types.LinkExpiry{}, l) == Some{deadline} : Maybe<&2, Nat>}
  for after: {Nat.is_ge(now, deadline) == True{} : Bool}
  for unpublished: {Anonymous.public_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) == False{} : Bool}
  {K.check(s, Types.Request{Types.Anonymous{}, now, Some{l}}, Types.Read{}, r) == False{} : Bool}

law stale_creator_link_grants_nothing:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +l: Nat
  for +target: Nat
  for +now: Nat
  for +r: Nat
  for link_target: {Facts.field(Replay.snapshot(s), Types.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}
  for creator_lost_editor: {Nat.is_lt(Anonymous.link_creator_role(Replay.snapshot(s), l, target), Types.editor()) == True{} : Bool}
  for unpublished: {Anonymous.public_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) == False{} : Bool}
  {K.check(s, Types.Request{Types.Anonymous{}, now, Some{l}}, Types.Read{}, r) == False{} : Bool}

law revoked_link_grants_nothing:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +l: Nat
  for +now: Nat
  for +r: Nat
  for revoked: {Facts.flag(Replay.snapshot(s), Types.LinkRevoked{}, l) == True{} : Bool}
  for unpublished: {Anonymous.public_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), r) == False{} : Bool}
  {K.check(s, Types.Request{Types.Anonymous{}, now, Some{l}}, Types.Read{}, r) == False{} : Bool}

law anonymous_never_above_viewer:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +now: Nat
  for +link: Maybe<&2, Nat>
  for +r: Nat
  {Nat.is_le(Views.role(Replay.snapshot(s), Types.Request{Types.Anonymous{}, now, link}, r), Types.viewer()) == True{} : Bool}

# R45: a creator or resource manager can revoke an existing link.
law authorized_link_revocation_succeeds:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +l: Nat
  for +target: Nat
  for target_record: {Facts.field(Replay.snapshot(s), Types.LinkTarget{}, l) == Some{target} : Maybe<&2, Nat>}
  for +a: Nat
  {Support.implies(Subjects.active(Replay.snapshot(s), u) && (Nat.is_eq(Facts.number(Facts.field(Replay.snapshot(s), Types.LinkCreator{}, l)), u) || K.check(s, Support.request(u), Types.Manage{}, target)), Support.succeeds(K.apply(s, Types.Person{u}, Types.RevokeLink{l}, at))) && Support.implies(P.active_actor(Replay.snapshot(s), Types.Token{a}) && Support.maybe_same(Facts.field(Replay.snapshot(s), Types.AgentOwner{}, a), Facts.field(Replay.snapshot(s), Types.LinkCreator{}, l)) && K.check(s, P.actor_request(Types.Token{a}, at), Types.Share{}, target), Support.succeeds(K.apply(s, Types.Token{a}, Types.RevokeLink{l}, at))) == True{} : Bool}
