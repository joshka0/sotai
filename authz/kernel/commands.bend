import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./replay.bend as Replay
import ./delegation.bend as D
import ./authority.bend as Auth
import ./lifecycle.bend as Life
import ./agents.bend as Agents
import ./admission.bend as Admission

# Error masking considers both move endpoints, not just the source.
def scope_targets(+scopes: Maybe<&2, List<&2, Nat>>) -> List<&2, Nat>:
  match scopes:
    case None{}: Nil{}
    case Some{roots}: roots

def command_targets(+xs: List<&2, T.Fact>, +cmd: T.Command) -> List<&2, Nat>:
  match cmd:
    case T.Grant{r, g, v}: [r]
    case T.Revoke{r, g}: [r]
    case T.Restrict{r}: [r]
    case T.Unrestrict{r}: [r]
    case T.Publish{r}: [r]
    case T.Unpublish{r}: [r]
    case T.CreateLink{r, e}: [r]
    case T.RevokeLink{l}: [F.number(F.field(xs, T.LinkTarget{}, l))]
    case T.CreateFolder{p}: [p]
    case T.CreatePage{p}: [p]
    case T.DeleteResource{r}: [r]
    case T.MoveResource{r, d}: [r, d]
    case T.CreateAgent{rank, scopes}: scope_targets(scopes)
    case T.EditAgent{a, rank, scopes}: scope_targets(scopes)
    case other: Nil{}

def targets_visible(+xs: List<&2, T.Fact>, +actor: T.Actor, +ids: List<&2, Nat>) -> Bool:
  match ids:
    case Nil{}: True{}
    case r <> rest: Auth.visible(xs, actor, r) && targets_visible(xs, actor, rest)

def masked(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +d: T.Decision) -> T.Decision:
  match d:
    case T.Permit{}: T.Permit{}
    case T.Reject{reason}: Bool.pick(T.Decision, targets_visible(xs, actor, command_targets(xs, cmd)), T.Reject{reason}, T.Reject{T.NotFoundReason{}})

# Rule 110: each change is decided against the state before the batch.
def space_grantee(+g: T.Subject) -> Bool:
  match g:
    case T.User{u}: True{}
    case T.Group{h}: True{}
    case other: False{}

def change_decision(+xs: List<&2, T.Fact>, +u: Nat, +c: T.SpaceChange) -> T.Decision:
  match c:
    case T.SpaceGrant{r, g, v}: D.valid_then(Nat.is_eq(Tree.node_kind(xs, r), 2n) && space_grantee(g), D.grant_decision(xs, u, r, g, v, False{}))
    case T.SpaceRevoke{r, g}: D.valid_then(Nat.is_eq(Tree.node_kind(xs, r), 2n) && space_grantee(g), D.grant_decision(xs, u, r, g, 0n, True{}))

def refusal(+index: Nat, +d: T.Decision, +rest: List<&2, T.Refusal>) -> List<&2, T.Refusal>:
  match d:
    case T.Permit{}: rest
    case T.Reject{reason}: T.Refusal{index, reason} <> rest

def refusals(+changes: List<&2, T.SpaceChange>, +xs: List<&2, T.Fact>, +u: Nat, +index: Nat) -> List<&2, T.Refusal>:
  match changes:
    case Nil{}: Nil{}
    case +c <> rest: refusal(index, masked(xs, T.Person{u}, Replay.change_command(c), change_decision(xs, u, c)), refusals(rest, xs, u, 1n+index))

def batch_verdict(+found: List<&2, T.Refusal>) -> T.Decision:
  match found:
    case Nil{}: T.Permit{}
    case h <> t: T.Reject{T.BatchRefused{h <> t}}

def nonempty(+changes: List<&2, T.SpaceChange>) -> Bool:
  match changes:
    case Nil{}: False{}
    case h <> t: True{}

# Rules 110-111: only an instance admin person submits a batch; it applies whole or not at all.
def batch_decision(+xs: List<&2, T.Fact>, +u: Nat, +changes: List<&2, T.SpaceChange>) -> T.Decision:
  Bool.pick(T.Decision, S.admin(xs, u), D.valid_then(nonempty(changes), batch_verdict(refusals(changes, xs, u, 0n))), T.Reject{T.Forbidden{}})

# Rule 137: the recorded creator may restrict an empty, open folder while they can create in its current parent.
def creator_restricts(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat) -> Bool:
  Nat.is_eq(Tree.node_kind(xs, r), 3n) && F.exists(F.field(xs, T.FolderCreator{}, r)) && Nat.is_eq(F.number(F.field(xs, T.FolderCreator{}, r)), u) &&
    Bool.not(F.flag(xs, T.Restricted{}, r)) && Bool.not(Tree.live_child(xs, xs, r)) && Auth.can(xs, T.Person{u}, T.Create{}, Tree.parent(xs, r))

# Control changes require a person manager; tokens never acquire manager.
def person_decision(+xs: List<&2, T.Fact>, +u: Nat, +cmd: T.Command, +now: Nat) -> T.Decision:
  match cmd:
    case T.Grant{r, g, v}: D.grant_decision(xs, u, r, g, v, False{})
    case T.Revoke{r, g}: D.grant_decision(xs, u, r, g, 0n, True{})
    case T.Restrict{r}: D.valid_then(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), D.require(D.manages(xs, u, r) || creator_restricts(xs, u, r)))
    case T.Unrestrict{r}: D.valid_then(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), D.require(D.manages(xs, u, r)))
    case T.Publish{r}: D.valid_then(Tree.alive(xs, r) && Nat.is_gt(r, 0n), D.require(D.manages(xs, u, r)))
    case T.Unpublish{r}: D.valid_then(Tree.alive(xs, r) && Nat.is_gt(r, 0n), D.require(D.manages(xs, u, r)))
    case T.CreateLink{r, e}: D.valid_then(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), D.require(Auth.can(xs, T.Person{u}, T.Share{}, r)))
    case T.RevokeLink{l}: Auth.revoke_link(xs, T.Person{u}, l)
    case T.CreateSpace{}: D.require(D.creates_space(xs, u))
    case T.CreateFolder{p}: D.valid_then(Tree.parent_valid(xs, p, False{}), D.require(Auth.can(xs, T.Person{u}, T.Create{}, p)))
    case T.CreatePage{p}: D.valid_then(Tree.parent_valid(xs, p, True{}), D.require(Auth.can(xs, T.Person{u}, T.Create{}, p)))
    case T.DeleteResource{r}: Auth.delete(xs, T.Person{u}, r)
    case T.MoveResource{r, d}: Auth.move(xs, T.Person{u}, r, d, now)
    case T.AddMember{g, m}: D.membership(xs, g, m, True{}, F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n}), False{})
    case T.RemoveMember{g, m}: D.membership(xs, g, m, False{}, F.has(xs, T.Fact{T.GroupManager{}, g, u, 0n}), False{})
    case T.AdminBatch{changes}: batch_decision(xs, u, changes)
    case other: Life.person(xs, u, cmd)

def token_control(+xs: List<&2, T.Fact>, +a: Nat, +owner_authority: Bool) -> T.Decision:
  D.require(owner_authority && Agents.control_ceiling(xs, a))

def token_membership_finish(+xs: List<&2, T.Fact>, +g: Nat, +m: T.Subject, +add: Bool, +d: T.Decision) -> T.Decision:
  match d:
    case T.Permit{}: D.membership(xs, g, m, add, True{}, False{})
    case T.Reject{r}: T.Reject{r}

def token_membership(+xs: List<&2, T.Fact>, +a: Nat, +g: Nat, +m: T.Subject, +add: Bool) -> T.Decision:
  token_membership_finish(xs, g, m, add, token_control(xs, a, F.has(xs, T.Fact{T.GroupManager{}, g, F.number(F.field(xs, T.AgentOwner{}, a)), 0n})))

def token_grant_finish(+g: T.Subject, +revoke: Bool, +d: T.Decision) -> T.Decision:
  match d:
    case T.Reject{reason}: T.Reject{reason}
    case T.Permit{}: D.valid_then(revoke || space_grantee(g), T.Permit{})

def token_grant(+xs: List<&2, T.Fact>, +a: Nat, +r: Nat, +g: T.Subject, +rank: Nat, +revoke: Bool) -> T.Decision:
  Bool.pick(T.Decision, Auth.can(xs, T.Token{a}, T.Share{}, r),
    token_grant_finish(g, revoke, D.grant_decision(xs, F.number(F.field(xs, T.AgentOwner{}, a)), r, g, rank, revoke)), T.Reject{T.Forbidden{}})

def token_decision(+xs: List<&2, T.Fact>, +a: Nat, +cmd: T.Command, +now: Nat) -> T.Decision:
  match cmd:
    case T.Grant{r, g, v}: token_grant(xs, a, r, g, v, False{})
    case T.Revoke{r, g}: token_grant(xs, a, r, g, 0n, True{})
    case T.CreateFolder{p}: D.valid_then(Tree.parent_valid(xs, p, False{}), D.require(Auth.can(xs, T.Token{a}, T.Create{}, p)))
    case T.CreatePage{p}: D.valid_then(Tree.parent_valid(xs, p, True{}), D.require(Auth.can(xs, T.Token{a}, T.Create{}, p)))
    case T.CreateLink{r, e}: D.valid_then(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n), D.require(Auth.can(xs, T.Token{a}, T.Share{}, r)))
    case T.RevokeLink{l}: Auth.revoke_link(xs, T.Token{a}, l)
    case T.DeleteResource{r}: Auth.delete(xs, T.Token{a}, r)
    case T.MoveResource{r, d}: Auth.move(xs, T.Token{a}, r, d, now)
    case T.CreateSpace{}: token_control(xs, a, D.creates_space(xs, F.number(F.field(xs, T.AgentOwner{}, a))))
    case T.AddMember{g, m}: token_membership(xs, a, g, m, True{})
    case T.RemoveMember{g, m}: token_membership(xs, a, g, m, False{})
    case other: T.Reject{T.Forbidden{}}

def decision(+xs: List<&2, T.Fact>, +actor: T.Actor, +cmd: T.Command, +now: Nat) -> T.Decision:
  match actor:
    case T.Person{u}: Bool.pick(T.Decision, S.active(xs, u), person_decision(xs, u, cmd, now), T.Reject{T.Forbidden{}})
    case T.Token{a}: Bool.pick(T.Decision, F.exists(S.actor_owner(xs, actor)), token_decision(xs, a, cmd, now), T.Reject{T.Forbidden{}})
    case T.Sync{}: Life.sync(xs, cmd)
    case T.SignIn{}: Admission.decision(xs, cmd)

def commit_decision(+state: T.State, +actor: T.Actor, +cmd: T.Command, +now: Nat, +d: T.Decision) -> T.Outcome:
  match d:
    case T.Permit{}: T.Accepted{T.Event{state, actor, cmd, now}}
    case T.Reject{reason}: T.Rejected{reason}

def apply(+state: T.State, +actor: T.Actor, +cmd: T.Command, +now: Nat) -> T.Outcome:
  +xs = Replay.snapshot(state)
  commit_decision(state, actor, cmd, now, masked(xs, actor, cmd, decision(xs, actor, cmd, now)))
