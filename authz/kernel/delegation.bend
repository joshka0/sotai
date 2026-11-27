import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./roles.bend as R
import ./agents.bend as A
import ./views.bend as V


def require(+ok: Bool) -> T.Decision:
  Bool.pick(T.Decision, ok, T.Permit{}, T.Reject{T.Forbidden{}})

def valid_then(+ok: Bool, +answer: T.Decision) -> T.Decision:
  Bool.pick(T.Decision, ok, answer, T.Reject{T.Invalid{}})

def grant_target(+xs: List<&2, T.Fact>, +g: T.Subject) -> Bool:
  match g:
    case T.User{u}: F.flag(xs, T.KnownUser{}, u)
    case T.Group{g}: S.group_exists(xs, g)
    case T.Agent{a}: A.live(xs, a)
    case T.Anonymous{}: False{}

def manages(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat) -> Bool:
  Nat.is_eq(R.private_role(xs, u, r), T.manager())

# Rules 108-109: an instance admin changes user and group roles on a live space only.
def recover(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +g: T.Subject) -> Bool:
  match g:
    case T.User{v}: S.admin(xs, u) && Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n)
    case T.Group{h}: S.admin(xs, u) && Tree.alive(xs, r) && Nat.is_eq(Tree.node_kind(xs, r), 2n)
    case other: False{}

# Rule 77 hides foreign and missing agents identically.
def agent_known_to(+xs: List<&2, T.Fact>, +u: Nat, +a: Nat) -> Bool:
  F.exists(F.field(xs, T.AgentOwner{}, a)) && (S.admin(xs, u) || Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, a)), u))

def grantee_known_to(+xs: List<&2, T.Fact>, +u: Nat, +g: T.Subject) -> Bool:
  match g:
    case T.Agent{a}: agent_known_to(xs, u, a)
    case other: True{}

# Authority precedes shape checks; a failed reader cannot probe grant tuples.
def grant_decision(+xs: List<&2, T.Fact>, +u: Nat, +r: Nat, +g: T.Subject, +rank: Nat, +revoke: Bool) -> T.Decision:
  Bool.pick(T.Decision, manages(xs, u, r) || recover(xs, u, r, g),
    Bool.pick(T.Decision, grantee_known_to(xs, u, g) || (revoke && Nat.is_gt(F.grant_value(xs, g, r), 0n)), valid_then(Tree.alive(xs, r) && (grant_target(xs, g) || (revoke && Nat.is_gt(F.grant_value(xs, g, r), 0n))) && (revoke || (Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()))), T.Permit{}), T.Reject{T.NotFoundReason{}}), T.Reject{T.Forbidden{}})

def creator_groups(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{r, o, v, w} <> rest:
      (F.same_relation(r, T.CreatorGroup{}) && S.member(xs, o, u)) || creator_groups(rest, xs, u)

def creates_space(+xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  S.active(xs, u) && (S.admin(xs, u) || F.flag(xs, T.CreatorUser{}, u) || creator_groups(xs, xs, u))

def other_admin(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{r, o, v, w} <> rest:
      (F.same_relation(r, T.Admin{}) && Nat.is_ne(o, u) && S.active(xs, o)) || other_admin(rest, xs, u)

def last_admin(+xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  S.admin(xs, u) && Bool.not(other_admin(xs, xs, u))

def removal(+xs: List<&2, T.Fact>, +u: Nat) -> T.Decision:
  valid_then(F.flag(xs, T.KnownUser{}, u), Bool.pick(T.Decision, last_admin(xs, u), T.Reject{T.LastAdmin{}}, T.Permit{}))

def member_valid(+xs: List<&2, T.Fact>, +who: T.Subject) -> Bool:
  match who:
    case T.User{u}: F.flag(xs, T.KnownUser{}, u)
    case T.Group{g}: S.group_exists(xs, g)
    case other: False{}

# R7/90: sync accepts only Entra users and synced groups.
def sync_nested_member(+xs: List<&2, T.Fact>, +who: T.Subject) -> Bool:
  match who:
    case T.User{u}: F.flag(xs, T.SyncedUser{}, u)
    case T.Group{g}: F.flag(xs, T.SyncedGroup{}, g)
    case other: True{}

def member_cycle(+xs: List<&2, T.Fact>, +g: Nat, +who: T.Subject) -> Bool:
  match who:
    case T.Group{h}: S.contains_group(xs, h, g)
    case other: False{}

def membership(+xs: List<&2, T.Fact>, +g: Nat, +who: T.Subject, +add: Bool, +authorized: Bool, +sync: Bool) -> T.Decision:
  Bool.pick(T.Decision, authorized,
    Bool.pick(T.Decision, Nat.is_eq(g, 0n), T.Reject{T.SystemGroup{}},
    Bool.pick(T.Decision, Bool.not(sync) && F.flag(xs, T.SyncedGroup{}, g), T.Reject{T.SyncOnly{}},
      valid_then(Bool.pick(Bool, sync, F.flag(xs, T.SyncedGroup{}, g), F.flag(xs, T.LocalGroup{}, g)) && member_valid(xs, who) && (Bool.not(sync && add) || sync_nested_member(xs, who)),
        Bool.pick(T.Decision, add && member_cycle(xs, g, who), T.Reject{T.Cycle{}}, require(authorized))))), T.Reject{T.Forbidden{}})

def members_valid(+xs: List<&2, T.Fact>, +g: Nat, +members: List<&2, T.Subject>) -> Bool:
  match members:
    case Nil{}: True{}
    case h <> rest: member_valid(xs, h) && sync_nested_member(xs, h) && Bool.not(member_cycle(xs, g, h)) && members_valid(xs, g, rest)

def scopes_valid(+xs: List<&2, T.Fact>, +scopes: List<&2, Nat>) -> Bool:
  match scopes:
    case Nil{}: True{}
    case r <> rest: Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && scopes_valid(xs, rest)

def ceiling_valid(+xs: List<&2, T.Fact>, +maximum: Nat, +scopes: Maybe<&2, List<&2, Nat>>) -> Bool:
  match scopes:
    case None{}: Nat.is_ge(maximum, T.viewer()) && Nat.is_le(maximum, T.manager())
    case Some{ss}: Nat.is_ge(maximum, T.viewer()) && Nat.is_le(maximum, T.manager()) && scopes_valid(xs, ss)

def scope_visibility(+xs: List<&2, T.Fact>, +u: Nat, +roots: List<&2, Nat>) -> Bool:
  match roots:
    case Nil{}: True{}
    case r <> rest: V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r) && scope_visibility(xs, u, rest)

def ceiling_visible(+xs: List<&2, T.Fact>, +u: Nat, +scopes: Maybe<&2, List<&2, Nat>>) -> Bool:
  match scopes:
    case None{}: True{}
    case Some{roots}: scope_visibility(xs, u, roots)
