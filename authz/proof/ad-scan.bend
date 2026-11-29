import Base
import ../kernel/types.bend as T
import ../kernel/facts.bend as F
import ../kernel/tree.bend as Tree
import ../kernel/views.bend as V
import ../kernel/authority.bend as Auth
import ../laws/intent-predicates.bend as P
import ../laws/move-progress.bend as MP
import ./logic.bend as L
import ./nat.bend as N
import ./outcomes.bend as Ox
import ./ni-lib.bend as NL
import ./ts-lib.bend as TS
import ./space-creator.bend as SC
import ./gl-law.bend as GLL
import ./cu-lib.bend as CL
import ./ad-lib.bend as AL

# Without a link the request time does not change a role.
def cv(actor: T.Actor, +xs: List<&2, T.Fact>, -at: Nat, +o: Nat, e: {V.can(xs, P.actor_request(actor, at), T.Delete{}, o) == True{} : Bool}) -> {Auth.can(xs, actor, T.Delete{}, o) == True{} : Bool}:
  match actor:
    case T.Person{u}:
      e
    case T.Token{a}:
      e
    case T.Sync{}:
      e
    case T.SignIn{}:
      e

def ab_step(rel: T.Relation, +o: Nat, +s: Nat, +v: Nat, +t: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +actor: T.Actor, +at: Nat, +root: Nat, hm: {F.has(xs, T.Fact{rel, o, s, v}) == True{} : Bool}, esh: {Bool.not((F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o) && Tree.beneath(xs, root, o)) || V.can(xs, P.actor_request(actor, at), T.Delete{}, o) == True{} : Bool}, rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, rp: {Nat.is_gt(root, 0n) == True{} : Bool}, ts: {TS.ts(xs, xs) == True{} : Bool}, ih: {Auth.all_below(V.candidates(t), xs, actor, root, T.Delete{}) == True{} : Bool}) -> {Auth.all_below(List.filter.put(Nat, o, V.candidates(t), CL.rg(rel)), xs, actor, root, T.Delete{}) == True{} : Bool}:
  match rel:
    case T.KnownUser{}:
      ih
    case T.Active{}:
      ih
    case T.Admin{}:
      ih
    case T.CreatorUser{}:
      ih
    case T.CreatorGroup{}:
      ih
    case T.LocalGroup{}:
      ih
    case T.SyncedGroup{}:
      ih
    case T.MemberUser{}:
      ih
    case T.MemberGroup{}:
      ih
    case T.GroupManager{}:
      ih
    case T.Space{}:
      Ox.and_true(Bool.not(Tree.alive(xs, o) && Tree.beneath(xs, root, o)) || Auth.can(xs, actor, T.Delete{}, o), Auth.all_below(V.candidates(t), xs, actor, root, T.Delete{}), L.or_true_l(Bool.not(Tree.alive(xs, o) && Tree.beneath(xs, root, o)), Auth.can(xs, actor, T.Delete{}, o), L.not_false(Tree.alive(xs, o) && Tree.beneath(xs, root, o), L.and_false_r(Tree.alive(xs, o), Tree.beneath(xs, root, o), AL.nsb(xs, root, o, SC.ex_field(xs, T.Space{}, o, s, v, hm), rk, rp, ts)))), ih)
    case T.Folder{}:
      Ox.and_true(Bool.not(Tree.alive(xs, o) && Tree.beneath(xs, root, o)) || Auth.can(xs, actor, T.Delete{}, o), Auth.all_below(V.candidates(t), xs, actor, root, T.Delete{}), NL.om(Tree.alive(xs, o) && Tree.beneath(xs, root, o), V.can(xs, P.actor_request(actor, at), T.Delete{}, o), Auth.can(xs, actor, T.Delete{}, o), esh, x => cv(actor, xs, at, o, x)), ih)
    case T.Page{}:
      Ox.and_true(Bool.not(Tree.alive(xs, o) && Tree.beneath(xs, root, o)) || Auth.can(xs, actor, T.Delete{}, o), Auth.all_below(V.candidates(t), xs, actor, root, T.Delete{}), NL.om(Tree.alive(xs, o) && Tree.beneath(xs, root, o), V.can(xs, P.actor_request(actor, at), T.Delete{}, o), Auth.can(xs, actor, T.Delete{}, o), esh, x => cv(actor, xs, at, o, x)), ih)
    case T.Tombstone{}:
      ih
    case T.GrantUser{}:
      ih
    case T.GrantGroup{}:
      ih
    case T.Restricted{}:
      ih
    case T.Published{}:
      ih
    case T.AgentOwner{}:
      ih
    case T.AgentMaximum{}:
      ih
    case T.AgentScope{}:
      ih
    case T.AgentBounded{}:
      ih
    case T.AgentRevoked{}:
      ih
    case T.LinkTarget{}:
      ih
    case T.LinkCreator{}:
      ih
    case T.LinkExpiry{}:
      ih
    case T.LinkRevoked{}:
      ih
    case T.FolderCreator{}:
      ih
    case T.GrantAgent{}:
      ih
    case T.RestrictGrant{}:
      ih
    case T.UsedId{}:
      ih
    case T.SyncedUser{}:
      ih
    case T.GroupDeleted{}:
      ih
    case T.SyncDisabled{}:
      ih
    case T.LocalDisabled{}:
      ih
    case T.UserDeleted{}:
      ih

# An editable subtree lets the actor delete every live node beneath the root.
def abd(scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +actor: T.Actor, +at: Nat, +root: Nat, ai: {GLL.allin(scan, xs) == True{} : Bool}, es: {MP.editable_subtree(scan, xs, P.actor_request(actor, at), root) == True{} : Bool}, +rk: {Nat.is_ge(Tree.node_kind(xs, root), 3n) == True{} : Bool}, +rp: {Nat.is_gt(root, 0n) == True{} : Bool}, +ts: {TS.ts(xs, xs) == True{} : Bool}) -> {Auth.all_below(V.candidates(scan), xs, actor, root, T.Delete{}) == True{} : Bool}:
  match scan:
    case Nil{}:
      {==}
    case T.Fact{+rel, +o, +s, +v} <> +t:
      +ai2 = ai
      +es2 = es
      ab_step(rel, o, s, v, t, xs, actor, at, root, L.and_l(F.has(xs, T.Fact{rel, o, s, v}), GLL.allin(t, xs), ai2), L.and_l(Bool.not((F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o) && Tree.beneath(xs, root, o)) || V.can(xs, P.actor_request(actor, at), T.Delete{}, o), MP.editable_subtree(t, xs, P.actor_request(actor, at), root), es2), rk, rp, ts, abd(t, xs, actor, at, root, L.and_r(F.has(xs, T.Fact{rel, o, s, v}), GLL.allin(t, xs), ai2), L.and_r(Bool.not((F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.alive(xs, o) && Tree.beneath(xs, root, o)) || V.can(xs, P.actor_request(actor, at), T.Delete{}, o), MP.editable_subtree(t, xs, P.actor_request(actor, at), root), es2), rk, rp, ts))

def dr(+xs: List<&2, T.Fact>, +actor: T.Actor, +r: Nat, e: {Auth.can(xs, actor, T.Delete{}, r) == True{} : Bool}) -> {Auth.can(xs, actor, T.Read{}, r) == True{} : Bool}:
  N.ge_trans(V.role(xs, Auth.request(actor), r), T.editor(), T.viewer(), e, {==})

def ab_mono(ids: List<&2, Nat>, +xs: List<&2, T.Fact>, +actor: T.Actor, +root: Nat, e: {Auth.all_below(ids, xs, actor, root, T.Delete{}) == True{} : Bool}) -> {Auth.all_below(ids, xs, actor, root, T.Read{}) == True{} : Bool}:
  match ids:
    case Nil{}:
      {==}
    case +r <> +rest:
      +e2 = e
      Ox.and_true(Bool.not(Tree.alive(xs, r) && Tree.beneath(xs, root, r)) || Auth.can(xs, actor, T.Read{}, r), Auth.all_below(rest, xs, actor, root, T.Read{}), NL.om(Tree.alive(xs, r) && Tree.beneath(xs, root, r), Auth.can(xs, actor, T.Delete{}, r), Auth.can(xs, actor, T.Read{}, r), L.and_l(Bool.not(Tree.alive(xs, r) && Tree.beneath(xs, root, r)) || Auth.can(xs, actor, T.Delete{}, r), Auth.all_below(rest, xs, actor, root, T.Delete{}), e2), x => dr(xs, actor, r, x)), ab_mono(rest, xs, actor, root, L.and_r(Bool.not(Tree.alive(xs, r) && Tree.beneath(xs, root, r)) || Auth.can(xs, actor, T.Delete{}, r), Auth.all_below(rest, xs, actor, root, T.Delete{}), e2)))
