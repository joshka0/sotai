import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/delegation.bend as D
import ../kernel/authority.bend as Auth
import ./support.bend as S
import ./intent-predicates.bend as P

# R24/44: every valid manager grant replaces one role; revoke needs no old role.
law manager_grant_revoke_succeed:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for +g: T.Subject
  for +rank: Nat
  for manager: {K.check(s, S.request(u), T.Manage{}, r) == True{} : Bool}
  for content: {Nat.is_gt(r, 0n) == True{} : Bool}
  for rank_valid: {Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()) == True{} : Bool}
  {S.implies(P.grant_recipient(R.snapshot(s), u, g), S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank)) && S.implies(P.grant_recipient(R.snapshot(s), u, g) || Nat.is_gt(F.grant_value(R.snapshot(s), g, r), 0n), S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n)) == True{} : Bool}

# R20/25/35/63: policy changes succeed; repeated barriers preserve projection.
law manager_policy_changes_succeed:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for manager: {K.check(s, S.request(u), T.Manage{}, r) == True{} : Bool}
  for content: {Nat.is_gt(r, 0n) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.Publish{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unpublish{r}, at)) && S.implies(Nat.is_ge(Tree.node_kind(R.snapshot(s), r), 3n), S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.Unrestrict{r}, at)) && S.implies(F.flag(R.snapshot(s), T.Restricted{}, r), S.same_facts(R.snapshot(T.Event{s, T.Person{u}, T.Restrict{r}, at}), R.snapshot(s))) && S.implies(Bool.not(F.flag(R.snapshot(s), T.Restricted{}, r)), S.same_facts(R.snapshot(T.Event{s, T.Person{u}, T.Unrestrict{r}, at}), R.snapshot(s)))) == True{} : Bool}

# R16/36/49: this applies to both a person and a token.
law editor_creates_children_and_links:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +p: Nat
  for +expiry: Maybe<&2, Nat>
  for request_actor: {P.active_actor(R.snapshot(s), actor) == True{} : Bool}
  for editor: {K.check(s, Auth.request(actor), T.Edit{}, p) == True{} : Bool}
  {S.implies(Tree.parent_valid(R.snapshot(s), p, False{}), S.succeeds(K.apply(s, actor, T.CreateFolder{p}, at))) && S.implies(Tree.parent_valid(R.snapshot(s), p, True{}), S.succeeds(K.apply(s, actor, T.CreatePage{p}, at))) && S.implies(Nat.is_ge(Tree.node_kind(R.snapshot(s), p), 3n), S.succeeds(K.apply(s, actor, T.CreateLink{p, expiry}, at))) == True{} : Bool}

# R8: membership need not name a fixed fixture user or group.
law local_manager_membership_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +g: Nat
  for +who: T.Subject
  for enabled: {Subjects.active(R.snapshot(s), u) == True{} : Bool}
  for local: {F.flag(R.snapshot(s), T.LocalGroup{}, g) == True{} : Bool}
  for manager: {F.has(R.snapshot(s), T.Fact{T.GroupManager{}, g, u, 0n}) == True{} : Bool}
  for member_valid: {P.member_valid(R.snapshot(s), who) == True{} : Bool}
  for acyclic: {P.member_cycle(R.snapshot(s), g, who) == False{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.AddMember{g, who}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveMember{g, who}, at)) == True{} : Bool}

# R7/55: sync can add, remove, and atomically set a valid member set.
law sync_membership_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +g: Nat
  for +who: T.Subject
  for +members: List<&2, T.Subject>
  for synced: {F.flag(R.snapshot(s), T.SyncedGroup{}, g) == True{} : Bool}
  for member_valid: {P.member_valid(R.snapshot(s), who) == True{} : Bool}
  for acyclic: {P.member_cycle(R.snapshot(s), g, who) == False{} : Bool}
  for set_valid: {P.members_valid(R.snapshot(s), g, members) == True{} : Bool}
  {S.implies(P.sync_member_valid(R.snapshot(s), who), S.succeeds(K.apply(s, T.Sync{}, T.AddMember{g, who}, at))) && S.succeeds(K.apply(s, T.Sync{}, T.RemoveMember{g, who}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.SetMembers{g, members}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.DeleteGroup{g}, at)) == True{} : Bool}

# The facts a grant or revoke of g on r may change: g's grant key on r, and a user's restrict origin there.
def role_change_key(+fact: T.Fact, +g: T.Subject, +r: Nat) -> Bool:
  match fact g:
    case T.Fact{rel, o, v, w} T.User{u}: Nat.is_eq(o, r) && Nat.is_eq(v, u) && (F.same_relation(rel, T.GrantUser{}) || F.same_relation(rel, T.RestrictGrant{}))
    case T.Fact{rel, o, v, w} T.Group{h}: Nat.is_eq(o, r) && Nat.is_eq(v, h) && F.same_relation(rel, T.GrantGroup{})
    case f other: False{}

def kept(+before: List<&2, T.Fact>, +after: List<&2, T.Fact>, +fact: T.Fact) -> Bool:
  Bool.pick(Bool, F.has(before, fact), F.has(after, fact), Bool.not(F.has(after, fact)))

# R108/113/118: an admin grants and revokes user and group roles on every live space,
# also when no manager remains. The grant sets exactly that role, the revoke removes it,
# and no other fact changes.
law admin_space_role_change_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for +g: T.Subject
  for +rank: Nat
  for administrator: {Subjects.admin(R.snapshot(s), u) == True{} : Bool}
  for space: {Nat.is_eq(Tree.node_kind(R.snapshot(s), r), 2n) == True{} : Bool}
  for alive: {Tree.alive(R.snapshot(s), r) == True{} : Bool}
  for user_or_group: {S.user_or_group(g) == True{} : Bool}
  for target: {P.grant_recipient(R.snapshot(s), u, g) == True{} : Bool}
  for rank_valid: {Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()) == True{} : Bool}
  for +fact: T.Fact
  {S.succeeds(K.apply(s, T.Person{u}, T.Grant{r, g, rank}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), g, r), rank) && S.succeeds(K.apply(s, T.Person{u}, T.Revoke{r, g}, at)) && Nat.is_eq(F.grant_value(R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), g, r), 0n) && S.implies(Bool.not(role_change_key(fact, g, r)), kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Grant{r, g, rank}, at}), fact) && kept(R.snapshot(s), R.snapshot(T.Event{s, T.Person{u}, T.Revoke{r, g}, at}), fact)) == True{} : Bool}
