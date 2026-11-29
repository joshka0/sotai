import Base
import ./types.bend as T
import ./facts.bend as F
import ./tree.bend as Tree

# Every explicit assignment, including a same-role grant, retires restoration.
def clear_origin(+xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat) -> List<&2, T.Fact>:
  match g:
    case T.User{u}: F.drop_key(xs, T.Fact{T.RestrictGrant{}, r, u, 0n})
    case other: xs

def write_grant(+xs: List<&2, T.Fact>, +g: T.Subject, +r: Nat, +rank: Nat) -> List<&2, T.Fact>:
  +base = F.drop_key(clear_origin(xs, g, r), F.numbered_grant(g, r, rank))
  Bool.pick(List<&2, T.Fact>, Nat.is_eq(rank, 0n), base, F.put(base, F.numbered_grant(g, r, rank)))

def manager_grant(+xs: List<&2, T.Fact>, +owner: Maybe<&2, Nat>, +r: Nat, +origin: Bool) -> List<&2, T.Fact>:
  match owner:
    case None{}: xs
    case Some{u}:
      +previous = F.grant_value(xs, T.User{u}, r)
      Bool.pick(List<&2, T.Fact>, origin && Nat.is_eq(previous, T.manager()), xs,
        Bool.pick(List<&2, T.Fact>, origin, F.set_field(write_grant(xs, T.User{u}, r, T.manager()), T.RestrictGrant{}, r, u, previous), write_grant(xs, T.User{u}, r, T.manager())))

def previous_role(+scan: List<&2, T.Fact>, +r: Nat, +u: Nat) -> Nat:
  match scan:
    case Nil{}: 0n
    case T.Fact{rel, object, subject, rank} <> rest:
      Bool.pick(Nat, F.same_relation(rel, T.RestrictGrant{}) && Nat.is_eq(object, r) && Nat.is_eq(subject, u), rank, previous_role(rest, r, u))

def restore_origin(+xs: List<&2, T.Fact>, +r: Nat, +owner: Maybe<&2, Nat>) -> List<&2, T.Fact>:
  match owner:
    case None{}: xs
    case Some{u}: write_grant(xs, T.User{u}, r, previous_role(xs, r, u))

def unrestrict(+xs: List<&2, T.Fact>, +r: Nat) -> List<&2, T.Fact>:
  F.remove(restore_origin(xs, r, F.field(xs, T.RestrictGrant{}, r)), T.Fact{T.Restricted{}, r, 0n, 0n})

def resource_policy(+r: T.Relation) -> Bool:
  F.same_relation(r, T.GrantUser{}) || F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.GrantAgent{}) || F.same_relation(r, T.Restricted{}) || F.same_relation(r, T.RestrictGrant{}) || F.same_relation(r, T.Published{}) || F.same_relation(r, T.FolderCreator{})

def link_relation(+r: T.Relation) -> Bool:
  F.same_relation(r, T.LinkTarget{}) || F.same_relation(r, T.LinkCreator{}) || F.same_relation(r, T.LinkExpiry{}) || F.same_relation(r, T.LinkRevoked{})

def keep_after_delete(+xs: List<&2, T.Fact>, +root: Nat, +fact: T.Fact) -> Bool:
  match fact:
    case T.Fact{rel, o, u, v}:
      Bool.not((resource_policy(rel) && Tree.beneath(xs, root, o)) || (link_relation(rel) && F.exists(F.field(xs, T.LinkTarget{}, o)) && Tree.beneath(xs, root, F.number(F.field(xs, T.LinkTarget{}, o)))))

def prune_subtree(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: Nil{}
    case h <> rest: List.filter.put(T.Fact, h, prune_subtree(rest, xs, root), keep_after_delete(xs, root, h))

def tombstones(+scan: List<&2, T.Fact>, +xs: List<&2, T.Fact>, +root: Nat, +acc: List<&2, T.Fact>) -> List<&2, T.Fact>:
  match scan:
    case Nil{}: acc
    case T.Fact{rel, o, u, v} <> rest:
      tombstones(rest, xs, root, Bool.pick(List<&2, T.Fact>, (F.same_relation(rel, T.Space{}) || F.same_relation(rel, T.Folder{}) || F.same_relation(rel, T.Page{})) && Tree.beneath(xs, root, o), F.put(acc, T.Fact{T.Tombstone{}, o, 0n, 0n}), acc))

def delete_subtree(+xs: List<&2, T.Fact>, +r: Nat) -> List<&2, T.Fact>:
  tombstones(xs, xs, r, prune_subtree(xs, xs, r))

def move(+xs: List<&2, T.Fact>, +r: Nat, +destination: Nat) -> List<&2, T.Fact>:
  F.set_field(xs, Bool.pick(T.Relation, Nat.is_eq(Tree.node_kind(xs, r), 3n), T.Folder{}, T.Page{}), r, destination, 0n)

def group_edges(+xs: List<&2, T.Fact>, +g: Nat) -> List<&2, T.Fact>:
  F.drop_field(F.drop_field(xs, T.MemberUser{}, g), T.MemberGroup{}, g)

def delete_group(+xs: List<&2, T.Fact>, +g: Nat) -> List<&2, T.Fact>:
  match xs:
    case Nil{}: [T.Fact{T.GroupDeleted{}, g, 0n, 0n}]
    case +h <> rest:
      T.Fact{r, o, u, v} = h
      List.filter.put(T.Fact, h, delete_group(rest, g), Bool.not(
        ((F.same_relation(r, T.LocalGroup{}) || F.same_relation(r, T.SyncedGroup{}) || F.same_relation(r, T.GroupManager{}) || F.same_relation(r, T.CreatorGroup{}) || F.same_relation(r, T.MemberUser{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(o, g)) ||
        ((F.same_relation(r, T.GrantGroup{}) || F.same_relation(r, T.MemberGroup{})) && Nat.is_eq(u, g))))
