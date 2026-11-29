import Base
import ../Kernel.bend as K
import ../kernel/types.bend as Types
import ../kernel/facts.bend as Facts
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/anonymous.bend as Anonymous
import ../kernel/replay.bend as Replay
import ../kernel/views.bend as Views
import ../kernel/delegation.bend as Delegation
import ./support.bend as Support
import ./intent-folder-creator.bend as Creator

# R12/18: grants inherit along uncut paths.
law grant_inherits:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +top: Nat
  for +r: Nat
  for +v: Nat
  for enabled: {Subjects.active(Replay.snapshot(s), u) == True{} : Bool}
  for alive: {Tree.alive(Replay.snapshot(s), r) == True{} : Bool}
  for grant: {Facts.has(Replay.snapshot(s), Types.Fact{Types.GrantUser{}, top, u, v}) == True{} : Bool}
  for path: {Anonymous.link_path(1n+List.length(&2, Types.Fact, Replay.snapshot(s)), Replay.snapshot(s), top, r) == True{} : Bool}
  {Nat.is_ge(Support.private(s, u, r), v) == True{} : Bool}

# R13: a stronger role keeps every action of a weaker role.
law ordered_roles:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +a: Types.Request
  for +b: Types.Request
  for +r: Nat
  for +action: Types.Action
  for order: {Nat.is_ge(Views.role(Replay.snapshot(s), a, r), Views.role(Replay.snapshot(s), b, r)) == True{} : Bool}
  for allowed: {K.check(s, b, action, r) == True{} : Bool}
  {K.check(s, a, action, r) == True{} : Bool}

law viewer_permissions:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: Types.Request
  for +r: Nat
  for role: {Views.role(Replay.snapshot(s), q, r) == Types.viewer() : Nat}
  {K.check(s, q, Types.Read{}, r) && Bool.not(K.check(s, q, Types.Comment{}, r)) == True{} : Bool}

law commenter_permissions:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: Types.Request
  for +r: Nat
  for role: {Views.role(Replay.snapshot(s), q, r) == Types.commenter() : Nat}
  {K.check(s, q, Types.Read{}, r) && K.check(s, q, Types.Comment{}, r) && Bool.not(K.check(s, q, Types.Edit{}, r)) == True{} : Bool}

law editor_permissions:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: Types.Request
  for +r: Nat
  for role: {Views.role(Replay.snapshot(s), q, r) == Types.editor() : Nat}
  {K.check(s, q, Types.Read{}, r) && K.check(s, q, Types.Comment{}, r) && K.check(s, q, Types.Create{}, r) && K.check(s, q, Types.Edit{}, r) && K.check(s, q, Types.MoveContent{}, r) && K.check(s, q, Types.Delete{}, r) && Support.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), K.check(s, q, Types.Share{}, r)) && Bool.not(K.check(s, q, Types.Manage{}, r)) == True{} : Bool}

law manager_permissions:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +q: Types.Request
  for +r: Nat
  for role: {Views.role(Replay.snapshot(s), q, r) == Types.manager() : Nat}
  {K.check(s, q, Types.Edit{}, r) && Support.implies(Nat.is_ge(Tree.node_kind(Replay.snapshot(s), r), 3n), K.check(s, q, Types.Share{}, r)) && K.check(s, q, Types.Manage{}, r) == True{} : Bool}

# R19: a direct lower grant can increase the effective role.
law lower_grant_progress:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: Types.Actor
  for +u: Nat
  for +r: Nat
  for enabled: {Subjects.active(Replay.snapshot(s), u) == True{} : Bool}
  for alive: {Tree.alive(Replay.snapshot(s), r) == True{} : Bool}
  for accepted: {Support.succeeds(K.apply(s, actor, Types.Grant{r, Types.User{u}, Types.editor()}, at)) == True{} : Bool}
  {K.check(Types.Event{s, actor, Types.Grant{r, Types.User{u}, Types.editor()}, at}, Support.request(u), Types.Edit{}, r) == True{} : Bool}

# R24/108: only a resource manager revokes roles, or an admin on a space.
law revoke_needs_manager:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for +g: Types.Subject
  for unmanaged: {K.check(s, Support.request(u), Types.Manage{}, r) == False{} : Bool}
  for not_admin_space_change: {(Subjects.admin(Replay.snapshot(s), u) && Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n) && Support.user_or_group(g)) == False{} : Bool}
  {Support.succeeds(K.apply(s, Types.Person{u}, Types.Revoke{r, g}, at)) == False{} : Bool}

# R24/108/109: granting needs manager, or an admin granting on a space.
law grant_needs_manager_or_recovery:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for +g: Types.Subject
  for +v: Nat
  for unmanaged: {K.check(s, Support.request(u), Types.Manage{}, r) == False{} : Bool}
  for not_recovery: {(Subjects.admin(Replay.snapshot(s), u) && Nat.is_eq(Tree.node_kind(Replay.snapshot(s), r), 2n) && Support.user_or_group(g) && Nat.is_ge(v, Types.viewer()) && Nat.is_le(v, Types.manager())) == False{} : Bool}
  {Support.succeeds(K.apply(s, Types.Person{u}, Types.Grant{r, g, v}, at)) == False{} : Bool}

# R25/137: changing barriers and publication needs manager; a restrict also passes by the full creator clause.
law policy_needs_manager:
  for +s: Types.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for unmanaged: {K.check(s, Support.request(u), Types.Manage{}, r) == False{} : Bool}
  {(Support.succeeds(K.apply(s, Types.Person{u}, Types.Restrict{r}, at)) && Bool.not(Creator.may_restrict(s, u, r))) || Support.succeeds(K.apply(s, Types.Person{u}, Types.Unrestrict{r}, at)) || Support.succeeds(K.apply(s, Types.Person{u}, Types.Publish{r}, at)) || Support.succeeds(K.apply(s, Types.Person{u}, Types.Unpublish{r}, at)) == False{} : Bool}
