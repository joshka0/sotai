import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/subjects.bend as Subjects
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ./actor-scope.bend as Scope

# Intent-side preconditions do not call command policy helpers.
def group_exists(+xs: List<&2, T.Fact>, +g: Nat) -> Bool:
  Nat.is_eq(g, 0n) || F.flag(xs, T.LocalGroup{}, g) || F.flag(xs, T.SyncedGroup{}, g)

def member_valid(+xs: List<&2, T.Fact>, +who: T.Subject) -> Bool:
  match who:
    case T.User{u}: F.flag(xs, T.KnownUser{}, u)
    case T.Group{g}: group_exists(xs, g)
    case other: False{}

def sync_member_valid(+xs: List<&2, T.Fact>, +who: T.Subject) -> Bool:
  member_valid(xs, who) && Scope.nested_member_allowed(xs, who)

def member_cycle(+xs: List<&2, T.Fact>, +g: Nat, +who: T.Subject) -> Bool:
  match who:
    case T.Group{h}: Subjects.contains_group(xs, h, g)
    case other: False{}

def members_valid(+xs: List<&2, T.Fact>, +g: Nat, +members: List<&2, T.Subject>) -> Bool:
  match members:
    case Nil{}: True{}
    case who <> rest: sync_member_valid(xs, who) && Bool.not(member_cycle(xs, g, who)) && members_valid(xs, g, rest)

def agent_exists(+xs: List<&2, T.Fact>, +a: Nat) -> Bool:
  F.exists(F.field(xs, T.AgentOwner{}, a)) && Bool.not(F.flag(xs, T.AgentRevoked{}, a))

def agent_known(+xs: List<&2, T.Fact>, +u: Nat, +a: Nat) -> Bool:
  F.exists(F.field(xs, T.AgentOwner{}, a)) && (Subjects.admin(xs, u) || Nat.is_eq(F.number(F.field(xs, T.AgentOwner{}, a)), u))

def grant_recipient(+xs: List<&2, T.Fact>, +u: Nat, +who: T.Subject) -> Bool:
  match who:
    case T.Agent{a}: agent_exists(xs, a) && agent_known(xs, u, a)
    case other: member_valid(xs, who)

def roots_valid(+xs: List<&2, T.Fact>, +u: Nat, +roots: List<&2, Nat>) -> Bool:
  match roots:
    case Nil{}: True{}
    case r <> rest: Tree.alive(xs, r) && (Nat.is_eq(Tree.node_kind(xs, r), 2n) || Nat.is_eq(Tree.node_kind(xs, r), 3n)) && V.visible(xs, T.Request{T.User{u}, 0n, None{}}, r) && roots_valid(xs, u, rest)

def ceiling_valid(+xs: List<&2, T.Fact>, +u: Nat, +rank: Nat, +roots: Maybe<&2, List<&2, Nat>>) -> Bool:
  match roots:
    case None{}: Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager())
    case Some{ids}: Nat.is_ge(rank, T.viewer()) && Nat.is_le(rank, T.manager()) && roots_valid(xs, u, ids)

def unbounded_editor(+xs: List<&2, T.Fact>, +a: Nat) -> Bool:
  Bool.not(F.flag(xs, T.AgentBounded{}, a)) && Nat.is_ge(F.number(F.field(xs, T.AgentMaximum{}, a)), T.editor())

def creator_group(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.CreatorGroup{}, g, z, v} <> rest: Subjects.member(xs, g, u) || creator_group(rest, xs, u)
    case h <> rest: creator_group(rest, xs, u)

def creates_space(+xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  Subjects.active(xs, u) && (Subjects.admin(xs, u) || F.flag(xs, T.CreatorUser{}, u) || creator_group(xs, xs, u))

def another_admin(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +target: Nat) -> Bool:
  match scan:
    case Nil{}: False{}
    case T.Fact{T.Admin{}, u, z, v} <> rest: (Nat.is_ne(u, target) && Subjects.active(xs, u)) || another_admin(rest, xs, target)
    case h <> rest: another_admin(rest, xs, target)

def last_admin(+xs: List<&2, T.Fact>, +u: Nat) -> Bool:
  Subjects.admin(xs, u) && Bool.not(another_admin(xs, xs, u))

def fresh_group(+xs: List<&2, T.Fact>, +g: Nat) -> Bool:
  Nat.is_gt(g, 0n) && Bool.not(group_exists(xs, g) || F.flag(xs, T.GroupDeleted{}, g))

def actor_request(+actor: T.Actor, +now: Nat) -> T.Request:
  match actor:
    case T.Person{u}: T.Request{T.User{u}, now, None{}}
    case T.Token{a}: T.Request{T.Agent{a}, now, None{}}
    case T.Sync{}: T.Request{T.Anonymous{}, now, None{}}
    case T.SignIn{}: T.Request{T.Anonymous{}, now, None{}}

def active_actor(+xs: List<&2, T.Fact>, +actor: T.Actor) -> Bool:
  match actor:
    case T.Person{u}: Subjects.active(xs, u)
    case T.Token{a}: agent_exists(xs, a) && Subjects.active(xs, F.number(F.field(xs, T.AgentOwner{}, a)))
    case T.Sync{}: False{}
    case T.SignIn{}: False{}

def enabled_subject(+xs: List<&2, T.Fact>, +who: T.Subject) -> Bool:
  match who:
    case T.User{u}: Subjects.active(xs, u)
    case T.Agent{a}: agent_exists(xs, a) && Subjects.active(xs, F.number(F.field(xs, T.AgentOwner{}, a)))
    case T.Anonymous{}: True{}
    case T.Group{g}: False{}
