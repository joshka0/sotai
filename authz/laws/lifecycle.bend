import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/replay.bend as R
import ../kernel/subjects.bend as Subjects
import ../kernel/delegation.bend as D
import ../kernel/agents.bend as Agents
import ../kernel/lifecycle.bend as Life
import ../kernel/seed.bend as Seed
import ../kernel/grants-view.bend as G
import ../kernel/views.bend as V
import ../kernel/tree.bend as Tree
import ../kernel/allocation.bend as A
import ./support.bend as S
import ./intent-predicates.bend as P

# R48: a user can create only an agent whose inferred owner is that user.
law owner_agent_lifecycle_succeeds:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +rank: Nat
  for +scopes: Maybe<&2, List<&2, Nat>>
  for enabled: {Subjects.active(R.snapshot(s), u) == True{} : Bool}
  for ceiling: {P.ceiling_valid(R.snapshot(s), u, rank, scopes) == True{} : Bool}
  {Bool.not(F.exists(F.field(R.snapshot(s), T.AgentOwner{}, A.next_agent(R.snapshot(s)))) || F.flag(R.snapshot(s), T.AgentRevoked{}, A.next_agent(R.snapshot(s)))) && S.maybe_same(F.field(R.snapshot(T.Event{s, T.Person{u}, T.CreateAgent{rank, scopes}, at}), T.AgentOwner{}, A.next_agent(R.snapshot(s))), Some{u}) && S.succeeds(K.apply(s, T.Person{u}, T.CreateAgent{rank, scopes}, at)) && S.succeeds(K.apply(T.Event{s, T.Person{u}, T.CreateAgent{rank, scopes}, at}, T.Person{u}, T.EditAgent{A.next_agent(R.snapshot(s)), rank, scopes}, at)) && S.succeeds(K.apply(T.Event{s, T.Person{u}, T.CreateAgent{rank, scopes}, at}, T.Person{u}, T.RevokeAgent{A.next_agent(R.snapshot(s))}, at)) == True{} : Bool}

law agent_edit_needs_owner:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +a: Nat
  for +rank: Nat
  for +scopes: Maybe<&2, List<&2, Nat>>
  for other_owner: {Nat.is_ne(F.number(F.field(R.snapshot(s), T.AgentOwner{}, a)), u) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.EditAgent{a, rank, scopes}, at)) == False{} : Bool}

# R55: appointments work on synced and local groups, independently of membership.
law admin_group_and_creator_changes_succeed:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +v: Nat
  for +g: Nat
  for +who: T.Subject
  for +name: String
  for +fresh: Nat
  for administrator: {Subjects.admin(R.snapshot(s), u) == True{} : Bool}
  for known: {F.flag(R.snapshot(s), T.KnownUser{}, v) == True{} : Bool}
  for group_exists: {Subjects.group_exists(R.snapshot(s), g) == True{} : Bool}
  for creator_target: {P.member_valid(R.snapshot(s), who) == True{} : Bool}
  {S.succeeds(K.apply(s, T.Person{u}, T.AppointManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RemoveManager{g, v}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.GrantCreator{who}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.RevokeCreator{who}, at)) && S.implies(P.fresh_group(R.snapshot(s), fresh), S.succeeds(K.apply(s, T.Person{u}, T.CreateGroup{fresh, False{}}, at)) && S.succeeds(K.apply(s, T.Sync{}, T.CreateGroup{fresh, True{}}, at))) && S.implies(F.flag(R.snapshot(s), T.SyncedGroup{}, g), S.succeeds(K.apply(s, T.Sync{}, T.RenameGroup{g, name}, at))) && S.implies(F.flag(R.snapshot(s), T.LocalGroup{}, g), S.succeeds(K.apply(s, T.Person{u}, T.RenameGroup{g, name}, at)) && S.succeeds(K.apply(s, T.Person{u}, T.DeleteGroup{g}, at))) == True{} : Bool}

# R59: unauthorized readers see neither the tuples nor different denial reasons.
law grants_are_private:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +u: Nat
  for +r: Nat
  for not_visible_admin: {Subjects.admin(R.snapshot(s), u) && V.visible(R.snapshot(s), S.request(u), r) == False{} : Bool}
  for not_manager: {K.check(s, S.request(u), T.Manage{}, r) == False{} : Bool}
  {K.list_grants(s, S.request(u), r) == T.GrantsNotFound{} : T.GrantAnswer}

law unauthorized_grant_revoke_have_same_denial:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for +a: T.Subject
  for +b: T.Subject
  for +rank: Nat
  for not_visible_admin: {Subjects.admin(R.snapshot(s), u) && V.visible(R.snapshot(s), S.request(u), r) == False{} : Bool}
  for not_manager: {K.check(s, S.request(u), T.Manage{}, r) == False{} : Bool}
  {K.apply(s, T.Person{u}, T.Grant{r, a, rank}, at) == K.apply(s, T.Person{u}, T.Revoke{r, b}, at) : T.Outcome}

# Rule 77 applies to hidden and missing agents, including grant recipients.
law foreign_agent_commands_are_not_found:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +a: Nat
  for +r: Nat
  for +rank: Nat
  for +scopes: Maybe<&2, List<&2, Nat>>
  for active: {Subjects.active(R.snapshot(s), u) == True{} : Bool}
  for not_admin: {Subjects.admin(R.snapshot(s), u) == False{} : Bool}
  for not_owner: {S.maybe_same(F.field(R.snapshot(s), T.AgentOwner{}, a), Some{u}) == False{} : Bool}
  {S.not_found(K.apply(s, T.Person{u}, T.EditAgent{a, rank, scopes}, at)) && S.not_found(K.apply(s, T.Person{u}, T.RevokeAgent{a}, at)) && S.implies(K.check(s, S.request(u), T.Manage{}, r), S.not_found(K.apply(s, T.Person{u}, T.Grant{r, T.Agent{a}, rank}, at)) && S.implies(Nat.is_eq(F.grant_value(R.snapshot(s), T.Agent{a}, r), 0n), S.not_found(K.apply(s, T.Person{u}, T.Revoke{r, T.Agent{a}}, at)))) == True{} : Bool}
