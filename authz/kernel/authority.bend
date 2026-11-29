import Base
import ./types.bend as T
import ./facts.bend as F
import ./subjects.bend as S
import ./tree.bend as Tree
import ./views.bend as V
import ./delegation.bend as D
import ./exposure.bend as Exposure

# Mutations use the same current action check as external queries.
def request(+actor: T.Actor) -> T.Request:
  match actor:
    case T.Person{u}: T.Request{T.User{u}, 0n, None{}}
    case T.Token{a}: T.Request{T.Agent{a}, 0n, None{}}
    case T.Sync{}: T.Request{T.Anonymous{}, 0n, None{}}
    case T.SignIn{}: T.Request{T.Anonymous{}, 0n, None{}}

def can(+xs: List<&2, T.Fact>, +actor: T.Actor, +action: T.Action, +r: Nat) -> Bool:
  V.can(xs, request(actor), action, r)

def visible(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat) -> Bool:
  V.visible(xs, request(actor), r)

def all_below(+ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, +action: T.Action) -> Bool:
  match ids:
    case Nil{}: True{}
    case r <> rest:
      (Bool.not(Tree.alive(xs, r) && Tree.beneath(xs, root, r)) || can(xs, actor, action, r)) && all_below(rest, xs, actor, root, action)

def delete(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat) -> T.Decision:
  D.valid_then(Tree.alive(xs, r) && Nat.is_gt(r, 0n),
    Bool.pick(T.Decision, Nat.is_eq(Tree.node_kind(xs, r), 2n), D.require(V.admin_actor(xs, actor) || can(xs, actor, T.Manage{}, r)),
      Bool.pick(T.Decision, all_below(V.candidates(xs), xs, actor, r, T.Read{}), D.require(all_below(V.candidates(xs), xs, actor, r, T.Delete{})), T.Reject{T.NotFoundReason{}})))

def move(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, +d: Nat, +now: Nat) -> T.Decision:
  D.valid_then(Tree.alive(xs, r) && Nat.is_ge(Tree.node_kind(xs, r), 3n) && Tree.parent_valid(xs, d, Nat.is_eq(Tree.node_kind(xs, r), 4n)) && Bool.not(Tree.beneath(xs, r, d)), D.require(can(xs, actor, T.MoveContent{}, r) && can(xs, actor, T.Create{}, d) && (Bool.not(Exposure.widens(xs, r, d, now)) || can(xs, actor, T.Manage{}, r))))

def owner_equal(+owner: Maybe<&2, Nat>, +u: Nat) -> Bool:
  match owner:
    case None{}: False{}
    case Some{v}: Nat.is_eq(v, u)

def owner_is(+xs: List<&2, T.Fact>, +actor: T.Actor, +u: Nat) -> Bool:
  owner_equal(S.actor_owner(xs, actor), u)

def token_link_authority(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat) -> Bool:
  match actor:
    case T.Token{a}: can(xs, actor, T.Share{}, r)
    case T.Person{u}: True{}
    case T.Sync{}: False{}
    case T.SignIn{}: False{}
def revoke_link(+xs: List<&2, T.Fact>, +actor: T.Actor, +l: Nat) -> T.Decision:
  D.valid_then(F.exists(F.field(xs, T.LinkTarget{}, l)), D.require(
    (owner_is(xs, actor, F.number(F.field(xs, T.LinkCreator{}, l))) && token_link_authority(xs, actor, F.number(F.field(xs, T.LinkTarget{}, l)))) || can(xs, actor, T.Manage{}, F.number(F.field(xs, T.LinkTarget{}, l)))))
