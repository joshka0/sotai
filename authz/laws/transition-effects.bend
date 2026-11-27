import Base
import ../Kernel.bend as K
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/replay.bend as R
import ../kernel/mutations.bend as M
import ../kernel/authority.bend as Auth
import ../kernel/allocation.bend as A
import ./support.bend as S

def grant_count(+scan: List<&2, T.Fact>, +g: T.Subject, +r: Nat) -> Nat:
  match scan:
    case Nil{}: 0n
    case T.Fact{rel, o, u, v} <> rest:
      (Bool.pick(Nat, F.has([T.Fact{rel, o, u, v}], F.numbered_grant(g, r, v)), 1n, 0n) + grant_count(rest, g, r) : Nat)

def allocates(+cmd: T.Command) -> Bool:
  match cmd:
    case T.CreateSpace{}: True{}
    case T.CreateFolder{p}: True{}
    case T.CreatePage{p}: True{}
    case T.CreateLink{r, e}: True{}
    case other: False{}

# R44: there is one role per subject/resource, including agent recipients.
law grant_keys_are_unique:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +g: T.Subject
  for +r: Nat
  for +a: Nat
  {Nat.is_le(grant_count(R.snapshot(s), g, r), 1n) && S.implies(F.flag(R.snapshot(s), T.AgentRevoked{}, a), Nat.is_eq(F.grant_value(R.snapshot(s), T.Agent{a}, r), 0n)) == True{} : Bool}

# R67: compare the actual history, not an origin marker in its projection.
law unrestrict_restores_prior_grant:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +u: Nat
  for +r: Nat
  for +rank: Nat
  for +grantor: T.Actor
  for +unrestrictor: T.Actor
  for open: {F.flag(R.snapshot(s), T.Restricted{}, r) == False{} : Bool}
  for restrict: {S.succeeds(K.apply(s, T.Person{u}, T.Restrict{r}, at)) == True{} : Bool}
  for unrestrict: {S.succeeds(K.apply(T.Event{s, T.Person{u}, T.Restrict{r}, at}, unrestrictor, T.Unrestrict{r}, at)) == True{} : Bool}
  {Nat.is_eq(F.grant_value(R.snapshot(T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, unrestrictor, T.Unrestrict{r}, at}), T.User{u}, r), F.grant_value(R.snapshot(s), T.User{u}, r)) && S.implies(S.succeeds(K.apply(T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at)) && S.succeeds(K.apply(T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at}, unrestrictor, T.Unrestrict{r}, at)), Nat.is_eq(F.grant_value(R.snapshot(T.Event{T.Event{T.Event{s, T.Person{u}, T.Restrict{r}, at}, grantor, T.Grant{r, T.User{u}, rank}, at}, unrestrictor, T.Unrestrict{r}, at}), T.User{u}, r), rank)) == True{} : Bool}

# R51: subtree deletion removes all access for every requester.
law deleted_subtree_is_unreadable:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +root: Nat
  for +r: Nat
  for +q: T.Request
  for below: {Tree.beneath(R.snapshot(s), root, r) == True{} : Bool}
  for accepted: {S.succeeds(K.apply(s, actor, T.DeleteResource{root}, at)) == True{} : Bool}
  {K.check(T.Event{s, actor, T.DeleteResource{root}, at}, q, T.Read{}, r) == False{} : Bool}

# R52: explicit grants/restrictions/publications travel with the moved item.
law move_preserves_explicit_policy:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +root: Nat
  for +destination: Nat
  for +rel: T.Relation
  for +r: Nat
  for +who: Nat
  for +value: Nat
  for below: {Tree.beneath(R.snapshot(s), root, r) == True{} : Bool}
  for policy: {M.resource_policy(rel) == True{} : Bool}
  for accepted: {S.succeeds(K.apply(s, actor, T.MoveResource{root, destination}, at)) == True{} : Bool}
  {F.has(R.snapshot(T.Event{s, actor, T.MoveResource{root, destination}, at}), T.Fact{rel, r, who, value}) == F.has(R.snapshot(s), T.Fact{rel, r, who, value}) : Bool}

# R57: allocated ids are not accepted inputs and never match an earlier used id.
law creation_never_reuses_an_id:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +cmd: T.Command
  for allocates: {allocates(cmd) == True{} : Bool}
  for accepted: {S.succeeds(K.apply(s, actor, cmd, at)) == True{} : Bool}
  {Bool.not(F.flag(R.snapshot(s), T.UsedId{}, A.next_id(R.snapshot(s)))) && F.flag(R.snapshot(T.Event{s, actor, cmd, at}), T.UsedId{}, A.next_id(R.snapshot(s))) == True{} : Bool}

# R16/36: apply and check cannot drift on child creation and sharing.
law accepted_create_and_share_pass_check:
  for +s: T.State
  for valid: {K.reachable(s) == True{} : Bool}
  for +at: Nat
  for +actor: T.Actor
  for +p: Nat
  for +expiry: Maybe<&2, Nat>
  {S.implies(S.succeeds(K.apply(s, actor, T.CreateFolder{p}, at)) || S.succeeds(K.apply(s, actor, T.CreatePage{p}, at)), K.check(s, Auth.request(actor), T.Create{}, p)) && S.implies(S.succeeds(K.apply(s, actor, T.CreateLink{p, expiry}, at)), K.check(s, Auth.request(actor), T.Share{}, p)) == True{} : Bool}
